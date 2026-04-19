import { readdirSync, readFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";
import {
  deepMergeJson,
  parseJsonObject,
  writeFileIfChanged,
  ensureSymlink,
  isErrnoException,
} from "./fs";
import { addToManifest } from "./manifest";
import { composeInstructions } from "./compose";
import { ADAPTERS, type AgentAdapter } from "./adapter";

export type SyncConfig = {
  agentsHome: string;
  cacheDir: string;
  homeDir: string;
  stateDir: string;
  dryRun: boolean;
  force: boolean;
  agents: string[];
};

export type SyncResult = {
  changed: string[];
  skipped: string[];
  actions: string[];
};

export function runSync(config: SyncConfig): SyncResult {
  const result: SyncResult = { changed: [], skipped: [], actions: [] };
  const adapters =
    config.agents.length > 0 ? ADAPTERS.filter((a) => config.agents.includes(a.name)) : ADAPTERS;
  for (const adapter of adapters) {
    syncAgent(adapter, config, result);
  }
  return result;
}

function readFileOrEmpty(filePath: string): string {
  try {
    return readFileSync(filePath, "utf8");
  } catch (err) {
    if (isErrnoException(err) && err.code === "ENOENT") return "";
    throw err;
  }
}

function collectRulePaths(rulesDir: string): string[] {
  try {
    return readdirSync(rulesDir)
      .filter((f) => f.endsWith(".md"))
      .map((f) => join(rulesDir, f));
  } catch (err) {
    if (isErrnoException(err) && err.code === "ENOENT") return [];
    throw err;
  }
}

function syncAgent(adapter: AgentAdapter, config: SyncConfig, result: SyncResult): void {
  const { agentsHome, cacheDir, homeDir, stateDir, dryRun } = config;
  const manifestPath = join(stateDir, "managed-files.json");

  const baseInstructions = readFileOrEmpty(adapter.baseInstructionsPath(agentsHome));
  const extensionPath = adapter.extensionInstructionsPath(agentsHome);
  const extension =
    extensionPath !== null && existsSync(extensionPath)
      ? readFileSync(extensionPath, "utf8")
      : null;

  const baseRulePaths = collectRulePaths(adapter.baseRulesDir(agentsHome));
  const agentRulesDir = adapter.agentRulesDir(agentsHome);
  const agentRulePaths = agentRulesDir !== null ? collectRulePaths(agentRulesDir) : [];
  const rulePaths = [...baseRulePaths, ...agentRulePaths];

  const composed = composeInstructions(baseInstructions, extension, rulePaths);
  const cacheFile = adapter.cacheFile(cacheDir);
  const symlinkTarget = adapter.symlinkTarget(homeDir);

  if (dryRun) {
    result.actions.push(`WRITE ${cacheFile}`);
    result.actions.push(`SYMLINK ${symlinkTarget} -> ${cacheFile}`);
  } else {
    if (!dryRun) {
      mkdirSync(stateDir, { recursive: true });
    }
    const cacheChanged = writeFileIfChanged(cacheFile, composed);
    if (cacheChanged) result.changed.push(cacheFile);

    const symlinkChanged = ensureSymlink(cacheFile, symlinkTarget);
    if (symlinkChanged) result.changed.push(symlinkTarget);

    addToManifest(manifestPath, cacheFile);
    addToManifest(manifestPath, symlinkTarget);
  }

  const settingsSource = adapter.settingsSource(agentsHome);
  const settingsTarget = adapter.settingsTarget(homeDir);
  if (settingsSource !== null && settingsTarget !== null && existsSync(settingsSource)) {
    const canonical = parseJsonObject(readFileSync(settingsSource, "utf8"));
    const existing = existsSync(settingsTarget)
      ? parseJsonObject(readFileSync(settingsTarget, "utf8"))
      : {};
    const merged = deepMergeJson(existing, canonical);
    const content = JSON.stringify(merged, null, 2) + "\n";
    if (dryRun) {
      result.actions.push(`MERGE ${settingsTarget}`);
    } else {
      const changed = writeFileIfChanged(settingsTarget, content);
      if (changed) result.changed.push(settingsTarget);
      addToManifest(manifestPath, settingsTarget);
    }
  }
}
