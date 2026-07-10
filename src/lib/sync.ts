import { readdirSync, readFileSync, existsSync, mkdirSync, lstatSync, readlinkSync } from "fs";
import { join, basename } from "path";
import {
  writeFileIfChanged,
  ensureSymlink,
  isErrnoException,
  RegularFileConflictError,
} from "./fs";
import { addToManifest, readManifest } from "./manifest";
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
  // base/rules and base/subagents are shared across every adapter, so a
  // missing one warns identically per adapter; collapse to a single line.
  result.warnings = [...new Set(result.warnings)];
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

// The manifest is the only durable record of which on-disk files agup wrote;
// a target that exists but isn't in it was placed there by something else
// (hand-authored, another tool) and must not be clobbered without --force.
function isForeignManagedFile(targetPath: string, manifestPath: string): boolean {
  if (!existsSync(targetPath)) return false;
  return !readManifest(manifestPath).files.includes(targetPath);
}

export type RuleCollection = {
  paths: string[];
  // True only when the dir is absent; a present-but-empty dir is not "missing".
  missing: boolean;
};

function walkRuleFiles(dir: string): string[] {
  const paths: string[] = [];
  // Directory iteration order is filesystem-dependent (APFS/ext4 can differ),
  // so sort at every level to keep composed rule order reproducible.
  for (const name of readdirSync(dir).sort()) {
    const entryPath = join(dir, name);
    if (lstatSync(entryPath).isDirectory()) {
      paths.push(...walkRuleFiles(entryPath));
    } else if (name.endsWith(".md")) {
      paths.push(entryPath);
    }
  }
  return paths;
}

function collectRulePaths(rulesDir: string): RuleCollection {
  try {
    return { paths: walkRuleFiles(rulesDir), missing: false };
  } catch (err) {
    if (isErrnoException(err) && err.code === "ENOENT") return { paths: [], missing: true };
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

  const baseRulesDir = adapter.baseRulesDir(agentsHome);
  const baseRules = collectRulePaths(baseRulesDir);
  if (baseRules.missing) {
    result.warnings.push(
      `Rules directory ${baseRulesDir} is missing; no ${adapter.name} rules from it were applied.`,
    );
  }
  // Per-agent overlay rule dirs (claude/rules, …) are optional and usually
  // absent, so a missing one is skipped silently; only base/* sources warn.
  const agentRulesDir = adapter.agentRulesDir(agentsHome);
  const agentRulePaths = agentRulesDir !== null ? collectRulePaths(agentRulesDir).paths : [];
  const rulePaths = [...baseRules.paths, ...agentRulePaths];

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

  if (isForeignManagedFile(target, manifestPath) && !config.force) {
    result.skipped.push(target);
    result.actions.push(`SKIP ${target} (foreign file exists, use --force to replace)`);
    result.warnings.push(
      `${target} was not written by agup and would be overwritten; skipped. Use --force to replace it.`,
    );
    return;
  }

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

  const subagentsDir = join(config.agentsHome, "base", "subagents");
  const subagents = collectRulePaths(subagentsDir);
  if (subagents.missing) {
    result.warnings.push(
      `Subagents directory ${subagentsDir} is missing; no global subagents were written.`,
    );
  }
  // Two source files under different subdirs can share a leaf name; without
  // this guard the second would silently clobber the first's target.
  const firstPathBySlug = new Map<string, string>();
  for (const sourcePath of subagents.paths) {
    const slug = basename(sourcePath, ".md");
    const firstPath = firstPathBySlug.get(slug);
    if (firstPath !== undefined) {
      result.warnings.push(
        `Subagent slug "${slug}" is defined in both ${firstPath} and ${sourcePath}; only ${firstPath} was written. Give each subagent file a unique name.`,
      );
      continue;
    }
    firstPathBySlug.set(slug, sourcePath);

    const { fileName, content, effort, warnings } = adapter.globalSubagentFile(
      slug,
      readFileSync(sourcePath, "utf8"),
    );
    result.warnings.push(...warnings);
    if (effort !== null && !isValidEffort(effort.target, effort.value)) {
      result.errors.push(
        `subagent "${slug}": effort "${effort.value}" is invalid for target "${effort.target}"`,
      );
      continue;
    }
    const targetPath = join(targetDir, fileName);
    if (isForeignManagedFile(targetPath, manifestPath) && !config.force) {
      result.skipped.push(targetPath);
      result.actions.push(`SKIP ${targetPath} (foreign file exists, use --force to replace)`);
      result.warnings.push(
        `Subagent "${slug}" target ${targetPath} was not written by agup and would be overwritten; skipped. Use --force to replace it.`,
      );
      continue;
    }
    if (config.dryRun) {
      result.actions.push(`WRITE ${targetPath}`);
      continue;
    }
    const changed = writeFileIfChanged(targetPath, content);
    if (changed) result.changed.push(targetPath);
    addToManifest(manifestPath, targetPath);
  }
}
