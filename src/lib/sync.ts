import { readdirSync, readFileSync, existsSync, mkdirSync, lstatSync, readlinkSync } from "fs";
import { join, basename } from "path";
import {
  writeFileIfChanged,
  ensureSymlink,
  isErrnoException,
  RegularFileConflictError,
} from "./fs";
import { addToManifest } from "./manifest";
import { composeInstructions, type RuleInput } from "./compose";
import { ADAPTERS, type AgentAdapter } from "./adapter";
import { parseRuleMeta } from "./rule";
import { isValidEffort } from "./effort";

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
  errors: string[];
  warnings: string[];
};

export function runSync(config: SyncConfig): SyncResult {
  const result: SyncResult = { changed: [], skipped: [], actions: [], errors: [], warnings: [] };
  const adapters =
    config.agents.length > 0 ? ADAPTERS.filter((a) => config.agents.includes(a.name)) : ADAPTERS;
  for (const adapter of adapters) {
    try {
      syncAgent(adapter, config, result);
    } catch (err) {
      result.errors.push(`${adapter.name}: ${err instanceof Error ? err.message : String(err)}`);
    }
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
  const { agentsHome, cacheDir, homeDir, stateDir, dryRun, force } = config;
  const manifestPath = join(stateDir, "managed-files.json");

  const baseInstructions = readFileOrEmpty(adapter.baseInstructionsPath(agentsHome));
  const extensionPath = adapter.extensionInstructionsPath(agentsHome);
  const extension =
    extensionPath !== null && existsSync(extensionPath)
      ? { content: readFileSync(extensionPath, "utf8"), path: extensionPath }
      : null;

  const baseRulePaths = collectRulePaths(adapter.baseRulesDir(agentsHome));
  const agentRulesDir = adapter.agentRulesDir(agentsHome);
  const agentRulePaths = agentRulesDir !== null ? collectRulePaths(agentRulesDir) : [];
  const rulePaths = [...baseRulePaths, ...agentRulePaths];

  const ruleInputs: RuleInput[] = rulePaths
    .map((p) => {
      const content = readFileSync(p, "utf8");
      const stem = basename(p, ".md");
      const { meta, body } = parseRuleMeta(content, stem);
      return { meta, body, absolutePath: p };
    })
    .filter((r) => r.meta.agents.length === 0 || r.meta.agents.includes(adapter.name));

  const baseInstructionsPath = adapter.baseInstructionsPath(agentsHome);
  const composed = composeInstructions(
    baseInstructions,
    baseInstructionsPath,
    extension,
    ruleInputs,
    adapter.loadingStrategy,
  );
  if (adapter.syncWarnings !== undefined) {
    result.warnings.push(...adapter.syncWarnings(composed, homeDir));
  }

  const cacheFile = adapter.cacheFile(cacheDir);
  const symlinkTarget = adapter.symlinkTarget(homeDir);

  // Check if a symlink already exists at symlinkTarget pointing somewhere other than cacheFile
  const existingLink = lstatSync(symlinkTarget, { throwIfNoEntry: false });
  if (existingLink?.isSymbolicLink() && readlinkSync(symlinkTarget) !== cacheFile) {
    if (!force) {
      result.skipped.push(symlinkTarget);
      result.actions.push(`SKIP ${symlinkTarget}`);
      return;
    }
  }

  if (dryRun) {
    result.actions.push(`WRITE ${cacheFile}`);
    result.actions.push(`SYMLINK ${symlinkTarget} -> ${cacheFile}`);
  } else {
    mkdirSync(stateDir, { recursive: true });
    const cacheChanged = writeFileIfChanged(cacheFile, composed);
    if (cacheChanged) result.changed.push(cacheFile);

    let symlinkChanged: boolean;
    try {
      symlinkChanged = ensureSymlink(cacheFile, symlinkTarget, force);
    } catch (err) {
      if (!(err instanceof RegularFileConflictError)) throw err;
      result.skipped.push(symlinkTarget);
      result.actions.push(`SKIP ${symlinkTarget} (regular file exists, use --force to replace)`);
      return;
    }
    if (symlinkChanged) result.changed.push(symlinkTarget);

    addToManifest(manifestPath, cacheFile);
    addToManifest(manifestPath, symlinkTarget);
  }

  const settingsSource = adapter.settingsSource(agentsHome);
  const settingsTarget = adapter.settingsTarget(homeDir);
  if (settingsSource !== null && settingsTarget !== null && existsSync(settingsSource)) {
    const existing = existsSync(settingsTarget) ? readFileSync(settingsTarget, "utf8") : "";
    const content = adapter.settingsMerge(readFileSync(settingsSource, "utf8"), existing);
    if (dryRun) {
      result.actions.push(`MERGE ${settingsTarget}`);
    } else {
      const changed = writeFileIfChanged(settingsTarget, content);
      if (changed) result.changed.push(settingsTarget);
      addToManifest(manifestPath, settingsTarget);
    }
  }

  materializeGlobalSubagents(adapter, config, result, manifestPath);
  materializeGlobalPolicy(adapter, config, result, manifestPath);
}

// Drops the canonical policy file verbatim at its global target. Unlike
// settings, this is never merged: the target directory (e.g. Gemini's
// ~/.gemini/policies/) loads and combines every file it finds, so agup's
// own attributed file just needs to exist byte-identical to its source.
function materializeGlobalPolicy(
  adapter: AgentAdapter,
  config: SyncConfig,
  result: SyncResult,
  manifestPath: string,
): void {
  const source = adapter.globalPolicySource(config.agentsHome);
  const target = adapter.globalPolicyTarget(config.homeDir);
  if (source === null || target === null || !existsSync(source)) return;

  const content = readFileSync(source, "utf8");
  if (config.dryRun) {
    result.actions.push(`WRITE ${target}`);
    return;
  }
  const changed = writeFileIfChanged(target, content);
  if (changed) result.changed.push(target);
  addToManifest(manifestPath, target);
}

function materializeGlobalSubagents(
  adapter: AgentAdapter,
  config: SyncConfig,
  result: SyncResult,
  manifestPath: string,
): void {
  const targetDir = adapter.globalSubagentsDir(config.homeDir);
  if (targetDir === null || adapter.globalSubagentFile === undefined) return;

  const sourcePaths = collectRulePaths(join(config.agentsHome, "base", "subagents"));
  for (const sourcePath of sourcePaths) {
    const slug = basename(sourcePath, ".md");
    const { fileName, content, effort } = adapter.globalSubagentFile(
      slug,
      readFileSync(sourcePath, "utf8"),
    );
    if (effort !== null && !isValidEffort(effort.target, effort.value)) {
      result.errors.push(
        `subagent "${slug}": effort "${effort.value}" is invalid for target "${effort.target}"`,
      );
      continue;
    }
    const targetPath = join(targetDir, fileName);
    if (config.dryRun) {
      result.actions.push(`WRITE ${targetPath}`);
      continue;
    }
    const changed = writeFileIfChanged(targetPath, content);
    if (changed) result.changed.push(targetPath);
    addToManifest(manifestPath, targetPath);
  }
}
