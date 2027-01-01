import {
  readdirSync,
  readFileSync,
  existsSync,
  mkdirSync,
  lstatSync,
  readlinkSync,
  unlinkSync,
  rmdirSync,
} from "fs";
import { join, basename, dirname, relative } from "path";
import {
  wouldChangeFile,
  writeFileIfChanged,
  ensureSymlink,
  isErrnoException,
  readSettingsObject,
  resolveSettings,
  RegularFileConflictError,
  writeExecutableFileIfChanged,
} from "./fs";
import { addToManifest, readManifest, writeManifest } from "./manifest";
import { readFootprint, writeFootprint } from "./footprint";
import {
  describeFinding,
  parseSettingsRecord,
  reconcileSettings,
} from "./settings-reconcile";
import { composeInstructions, type RuleInput } from "./compose";
import { ADAPTERS, type AgentAdapter } from "./adapter";
import { parseRuleMeta } from "./rule";
import { isValidEffort } from "./effort";
import { parseCanonicalSubagent } from "./subagent";

export type SyncConfig = {
  agentsHome: string;
  cacheDir: string;
  homeDir: string;
  stateDir: string;
  dryRun: boolean;
  force: boolean;
  agents: string[];
  // ISO 8601 instant stamped on provenance markers this run writes. Owned by
  // the caller (the sync command reads the real clock once, at the process
  // boundary) so every write in the run shares one instant and the merge
  // logic itself stays a pure function of its inputs.
  now: string;
  // XDG cache home for $XDG_CACHE_HOME in Claude's settings. Resolved by the
  // caller; absent means the XDG default, <homeDir>/.cache.
  cacheHome?: string;
};

// What kind of on-disk artifact a change touched. Drives how the printer
// narrates it (compose+symlink chain for instructions, verbatim write for the
// rest) and what source→target provenance it shows.
export type ChangeKind =
  "instructions" | "settings" | "subagent" | "policy" | "hook";

// One structured record per step the engine takes. This ordered log is the
// single source of truth the printer renders at each verbosity level; the
// convenience arrays on SyncResult are derived views over it, never mutated
// independently. `changed` is false when a write was a no-op (content already
// current); `dryRun` marks a would-write the engine deliberately skipped.
export type SyncOp =
  | {
      kind: "change";
      agent: string;
      change: ChangeKind;
      target: string;
      // Ordered provenance: for instructions, base + extension + composed
      // rules in compose order; otherwise the single canonical source.
      sources: string[];
      // The cache file an instruction symlink resolves to; null for direct
      // writes (settings/subagent/policy).
      linkDest: string | null;
      changed: boolean;
      dryRun: boolean;
    }
  | { kind: "skip"; agent: string; target: string; reason: string }
  // Settings in `target` that the source does not manage, seen for the first
  // time and left in place. Paths only: values can be secret.
  | { kind: "kept"; agent: string; target: string; settings: string[] }
  | { kind: "read"; agent: string; path: string }
  | { kind: "manifest"; agent: string; path: string }
  | { kind: "warning"; agent: string; message: string }
  | { kind: "error"; agent: string; message: string };

export type SyncResult = {
  ops: SyncOp[];
  changed: string[];
  skipped: string[];
  warnings: string[];
  errors: string[];
};

export function runSync(config: SyncConfig): SyncResult {
  const ops: SyncOp[] = [];
  const adapters =
    config.agents.length > 0
      ? ADAPTERS.filter((a) => config.agents.includes(a.name))
      : ADAPTERS;
  for (const adapter of adapters) {
    try {
      syncAgent(adapter, config, ops);
    } catch (err) {
      ops.push({
        kind: "error",
        agent: adapter.name,
        message: `${adapter.name}: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }
  return finalize(ops);
}

function finalize(ops: SyncOp[]): SyncResult {
  const changed: string[] = [];
  const skipped: string[] = [];
  const errors: string[] = [];
  // base/rules and base/subagents are shared across every adapter, so a
  // missing one warns identically per adapter; collapse to a single line.
  const seenWarnings = new Set<string>();
  const warnings: string[] = [];
  for (const op of ops) {
    if (op.kind === "change" && op.changed && !op.dryRun)
      changed.push(op.target);
    else if (op.kind === "skip") skipped.push(op.target);
    else if (op.kind === "error") errors.push(op.message);
    else if (op.kind === "warning" && !seenWarnings.has(op.message)) {
      seenWarnings.add(op.message);
      warnings.push(op.message);
    }
  }
  return { ops, changed, skipped, warnings, errors };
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
function isForeignManagedFile(
  targetPath: string,
  manifestPath: string,
): boolean {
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

function walkHookFiles(dir: string): string[] {
  const paths: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const entryPath = join(dir, name);
    const entry = lstatSync(entryPath);
    if (entry.isDirectory()) paths.push(...walkHookFiles(entryPath));
    else if (entry.isFile()) paths.push(entryPath);
  }
  return paths;
}

function collectRulePaths(rulesDir: string): RuleCollection {
  try {
    return { paths: walkRuleFiles(rulesDir), missing: false };
  } catch (err) {
    if (isErrnoException(err) && err.code === "ENOENT")
      return { paths: [], missing: true };
    throw err;
  }
}

function syncAgent(
  adapter: AgentAdapter,
  config: SyncConfig,
  ops: SyncOp[],
): void {
  const { agentsHome, cacheDir, homeDir, stateDir, dryRun, force } = config;
  const agent = adapter.name;
  const manifestPath = join(stateDir, "managed-files.json");

  const baseInstructionsPath = adapter.baseInstructionsPath(agentsHome);
  ops.push({ kind: "read", agent, path: baseInstructionsPath });
  const baseInstructions = readFileOrEmpty(baseInstructionsPath);
  const extensionPath = adapter.extensionInstructionsPath(agentsHome);
  const extension =
    extensionPath !== null && existsSync(extensionPath)
      ? { content: readFileSync(extensionPath, "utf8"), path: extensionPath }
      : null;
  if (extension !== null)
    ops.push({ kind: "read", agent, path: extension.path });

  const baseRulesDir = adapter.baseRulesDir(agentsHome);
  const baseRules = collectRulePaths(baseRulesDir);
  if (baseRules.missing) {
    ops.push({
      kind: "warning",
      agent,
      message: `Rules directory ${baseRulesDir} is missing; no rules from it were applied.`,
    });
  }
  // Per-agent overlay rule dirs (claude/rules, …) are optional and usually
  // absent, so a missing one is skipped silently; only base/* sources warn.
  const agentRulesDir = adapter.agentRulesDir(agentsHome);
  const agentRulePaths =
    agentRulesDir !== null ? collectRulePaths(agentRulesDir).paths : [];
  const rulePaths = [...baseRules.paths, ...agentRulePaths];

  const ruleInputs: RuleInput[] = rulePaths
    .map((p) => {
      ops.push({ kind: "read", agent, path: p });
      const content = readFileSync(p, "utf8");
      const stem = basename(p, ".md");
      const { meta, body } = parseRuleMeta(content, stem);
      return { meta, body, absolutePath: p };
    })
    .filter(
      (r) => r.meta.agents.length === 0 || r.meta.agents.includes(adapter.name),
    );

  const composed = composeInstructions(
    baseInstructions,
    baseInstructionsPath,
    extension,
    ruleInputs,
    adapter.loadingStrategy,
  );
  if (adapter.syncWarnings !== undefined) {
    for (const message of adapter.syncWarnings(composed, homeDir)) {
      ops.push({ kind: "warning", agent, message });
    }
  }

  const cacheFile = adapter.cacheFile(cacheDir);
  const symlinkTarget = adapter.symlinkTarget(homeDir);
  const composeSources = [
    baseInstructionsPath,
    ...(extension !== null ? [extension.path] : []),
    ...ruleInputs.map((r) => r.absolutePath),
  ];

  // A symlink already pointing elsewhere is a foreign target: preserve it
  // unless --force, and skip the rest of this agent's instruction write.
  const existingLink = lstatSync(symlinkTarget, { throwIfNoEntry: false });
  if (
    existingLink?.isSymbolicLink() &&
    readlinkSync(symlinkTarget) !== cacheFile &&
    !force
  ) {
    ops.push({
      kind: "skip",
      agent,
      target: symlinkTarget,
      reason: "symlink points elsewhere, use --force to replace",
    });
    ops.push({
      kind: "warning",
      agent,
      message: `${symlinkTarget} points elsewhere; left unchanged. Use --force to replace it.`,
    });
    return;
  }

  if (dryRun) {
    if (existingLink && !existingLink.isSymbolicLink() && !force) {
      ops.push({
        kind: "skip",
        agent,
        target: symlinkTarget,
        reason: "regular file exists, use --force to replace",
      });
      return;
    }
    const linkIsCurrent =
      existingLink?.isSymbolicLink() &&
      readlinkSync(symlinkTarget) === cacheFile;
    ops.push({
      kind: "change",
      agent,
      change: "instructions",
      target: symlinkTarget,
      sources: composeSources,
      linkDest: cacheFile,
      changed: !linkIsCurrent || wouldChangeFile(cacheFile, composed),
      dryRun: true,
    });
  } else {
    mkdirSync(stateDir, { recursive: true });
    const cacheChanged = writeFileIfChanged(cacheFile, composed);

    let symlinkChanged: boolean;
    try {
      symlinkChanged = ensureSymlink(cacheFile, symlinkTarget, force);
    } catch (err) {
      if (!(err instanceof RegularFileConflictError)) throw err;
      ops.push({
        kind: "skip",
        agent,
        target: symlinkTarget,
        reason: "regular file exists, use --force to replace",
      });
      return;
    }

    addToManifest(manifestPath, cacheFile);
    ops.push({ kind: "manifest", agent, path: cacheFile });
    addToManifest(manifestPath, symlinkTarget);
    ops.push({ kind: "manifest", agent, path: symlinkTarget });
    ops.push({
      kind: "change",
      agent,
      change: "instructions",
      target: symlinkTarget,
      sources: composeSources,
      linkDest: cacheFile,
      changed: cacheChanged || symlinkChanged,
      dryRun: false,
    });
  }

  materializeBaseHooks(adapter, config, ops, manifestPath);
  syncSettings(adapter, config, ops, manifestPath);

  materializeGlobalSubagents(adapter, config, ops, manifestPath);
  materializeGlobalPolicy(adapter, config, ops, manifestPath);
}

function materializeBaseHooks(
  adapter: AgentAdapter,
  config: SyncConfig,
  ops: SyncOp[],
  manifestPath: string,
): void {
  const targetDir = adapter.globalHooksDir(config.homeDir);
  if (targetDir === null) return;

  const sourceDir = join(config.agentsHome, "base", "hooks");
  let sourcePaths: string[];
  try {
    sourcePaths = walkHookFiles(sourceDir);
  } catch (err) {
    if (isErrnoException(err) && err.code === "ENOENT") return;
    throw err;
  }

  for (const sourcePath of sourcePaths) {
    const targetPath = join(targetDir, relative(sourceDir, sourcePath));
    if (isForeignManagedFile(targetPath, manifestPath) && !config.force) {
      ops.push({
        kind: "skip",
        agent: adapter.name,
        target: targetPath,
        reason: "foreign file exists, use --force to replace",
      });
      ops.push({
        kind: "warning",
        agent: adapter.name,
        message: `${targetPath} was not written by agup and would be overwritten; skipped. Use --force to replace it.`,
      });
      continue;
    }

    ops.push({ kind: "read", agent: adapter.name, path: sourcePath });
    const content = readFileSync(sourcePath, "utf8");
    const mode = lstatSync(sourcePath).mode & 0o777;
    if (config.dryRun) {
      ops.push({
        kind: "change",
        agent: adapter.name,
        change: "hook",
        target: targetPath,
        sources: [sourcePath],
        linkDest: null,
        changed: wouldChangeFile(targetPath, content),
        dryRun: true,
      });
      continue;
    }

    const changed = writeExecutableFileIfChanged(targetPath, content, mode);
    addToManifest(manifestPath, targetPath);
    ops.push({ kind: "manifest", agent: adapter.name, path: targetPath });
    ops.push({
      kind: "change",
      agent: adapter.name,
      change: "hook",
      target: targetPath,
      sources: [sourcePath],
      linkDest: null,
      changed,
      dryRun: false,
    });
  }
}

// Delivers a tool's settings file. Adapters with a settingsMerge fold the
// source into the target themselves. The others share the file with a tool
// that writes to it too, so the target is reconciled against what agup wrote
// last time; a file agup never wrote is left alone unless --force.
function syncSettings(
  adapter: AgentAdapter,
  config: SyncConfig,
  ops: SyncOp[],
  manifestPath: string,
): void {
  const { agentsHome, homeDir, stateDir, dryRun, force } = config;
  const agent = adapter.name;
  const source = adapter.settingsSource(agentsHome);
  const target = adapter.settingsTarget(homeDir);
  if (source === null || target === null || !existsSync(source)) return;

  const footprintStorePath = join(stateDir, "settings-footprints.json");
  let content: string;
  let footprint: unknown;
  let changed: boolean;
  if (adapter.limitKeys !== undefined) {
    const isForeign = isForeignManagedFile(target, manifestPath);
    if (isForeign && !force) {
      ops.push({
        kind: "skip",
        agent,
        target,
        reason: "foreign file exists, use --force to replace",
      });
      ops.push({
        kind: "warning",
        agent,
        message: `${target} was not written by agup and would be overwritten; skipped. Use --force to replace it.`,
      });
      return;
    }
    ops.push({ kind: "read", agent, path: source });
    const live = existsSync(target) ? readSettingsObject(target) : null;
    const reconciled = reconcileSettings({
      source: resolveSettings(readSettingsObject(source), {
        home: homeDir,
        cacheHome: config.cacheHome ?? join(homeDir, ".cache"),
      }),
      live,
      record: isForeign
        ? null
        : parseSettingsRecord(readFootprint(footprintStorePath, target)),
      limitKeys: adapter.limitKeys,
    });
    for (const finding of reconciled.findings)
      ops.push({
        kind: "warning",
        agent,
        message: `${target}: ${describeFinding(finding)}`,
      });
    if (reconciled.newlyKept.length > 0)
      ops.push({
        kind: "kept",
        agent,
        target,
        settings: reconciled.newlyKept,
      });
    content = JSON.stringify(reconciled.settings, null, 2) + "\n";
    footprint = reconciled.record;
    // Compared as settings, not text: the tool's own formatting is no change.
    changed =
      live === null ||
      JSON.stringify(live) !== JSON.stringify(reconciled.settings);
  } else {
    if (adapter.settingsMerge === undefined) return;
    ops.push({ kind: "read", agent, path: source });
    const existing = existsSync(target) ? readFileSync(target, "utf8") : "";
    const merged = adapter.settingsMerge(
      readFileSync(source, "utf8"),
      existing,
      readFootprint(footprintStorePath, target),
      config.now,
    );
    content = merged.content;
    footprint = merged.footprint;
    changed = wouldChangeFile(target, content);
  }

  if (dryRun) {
    ops.push({
      kind: "change",
      agent,
      change: "settings",
      target,
      sources: [source],
      linkDest: null,
      changed,
      dryRun: true,
    });
    return;
  }
  if (changed) writeFileIfChanged(target, content);
  addToManifest(manifestPath, target);
  ops.push({ kind: "manifest", agent, path: target });
  // Silent internal state, no SyncOp: replaying it next sync is what tells
  // agup's own earlier writes from everyone else's.
  writeFootprint(footprintStorePath, target, footprint);
  ops.push({
    kind: "change",
    agent,
    change: "settings",
    target,
    sources: [source],
    linkDest: null,
    changed,
    dryRun: false,
  });
}

// Drops the canonical policy file verbatim at its global target, a file of
// agup's own next to any policy files the user keeps in that directory.
function materializeGlobalPolicy(
  adapter: AgentAdapter,
  config: SyncConfig,
  ops: SyncOp[],
  manifestPath: string,
): void {
  const agent = adapter.name;
  const source = adapter.globalPolicySource(config.agentsHome);
  const target = adapter.globalPolicyTarget(config.homeDir);
  if (source === null || target === null || !existsSync(source)) return;

  if (isForeignManagedFile(target, manifestPath) && !config.force) {
    ops.push({
      kind: "skip",
      agent,
      target,
      reason: "foreign file exists, use --force to replace",
    });
    ops.push({
      kind: "warning",
      agent,
      message: `${target} was not written by agup and would be overwritten; skipped. Use --force to replace it.`,
    });
    return;
  }

  ops.push({ kind: "read", agent, path: source });
  const content = readFileSync(source, "utf8");
  if (config.dryRun) {
    ops.push({
      kind: "change",
      agent,
      change: "policy",
      target,
      sources: [source],
      linkDest: null,
      changed: wouldChangeFile(target, content),
      dryRun: true,
    });
    return;
  }
  const changed = writeFileIfChanged(target, content);
  addToManifest(manifestPath, target);
  ops.push({ kind: "manifest", agent, path: target });
  ops.push({
    kind: "change",
    agent,
    change: "policy",
    target,
    sources: [source],
    linkDest: null,
    changed,
    dryRun: false,
  });
}

function materializeGlobalSubagents(
  adapter: AgentAdapter,
  config: SyncConfig,
  ops: SyncOp[],
  manifestPath: string,
): void {
  const agent = adapter.name;
  const targetDir = adapter.globalSubagentsDir(config.homeDir);
  if (targetDir === null || adapter.globalSubagentFile === undefined) return;

  const subagentsDir = join(config.agentsHome, "base", "subagents");
  const subagents = collectRulePaths(subagentsDir);
  if (subagents.missing) {
    ops.push({
      kind: "warning",
      agent,
      message: `Subagents directory ${subagentsDir} is missing; no global subagents were written.`,
    });
  }
  // Two source files under different subdirs can share a leaf name; without
  // this guard the second would silently clobber the first's target.
  const firstPathByName = new Map<string, string>();
  const firstPathByTarget = new Map<string, string>();
  const currentTargets = new Set<string>();
  for (const sourcePath of subagents.paths) {
    const slug = basename(sourcePath, ".md");
    const sourceMarkdown = readFileSync(sourcePath, "utf8");
    const parsed = parseCanonicalSubagent(sourceMarkdown, slug);
    for (const error of parsed.errors)
      ops.push({ kind: "error", agent, message: error });
    if (parsed.errors.length > 0) continue;
    const firstPath = firstPathByName.get(parsed.name ?? "");
    if (firstPath !== undefined) {
      ops.push({
        kind: "error",
        agent,
        message: `duplicate name "${parsed.name}" defined in ${firstPath} and ${sourcePath}.`,
      });
      continue;
    }
    firstPathByName.set(parsed.name ?? "", sourcePath);

    ops.push({ kind: "read", agent, path: sourcePath });
    const { fileName, content, effort, warnings } = adapter.globalSubagentFile(
      slug,
      sourceMarkdown,
      parsed,
    );
    for (const message of warnings)
      ops.push({ kind: "warning", agent, message });
    if (effort !== null && !isValidEffort(effort.target, effort.value)) {
      ops.push({
        kind: "error",
        agent,
        message: `subagent "${slug}": effort "${effort.value}" is invalid for target "${effort.target}"`,
      });
      continue;
    }
    const targetPath = join(targetDir, fileName);
    const firstTargetPath = firstPathByTarget.get(targetPath);
    if (firstTargetPath !== undefined) {
      ops.push({
        kind: "error",
        agent,
        message: `duplicate target "${targetPath}" defined in ${firstTargetPath} and ${sourcePath}.`,
      });
      continue;
    }
    firstPathByTarget.set(targetPath, sourcePath);
    currentTargets.add(targetPath);
    if (isForeignManagedFile(targetPath, manifestPath) && !config.force) {
      ops.push({
        kind: "skip",
        agent,
        target: targetPath,
        reason: "foreign file exists, use --force to replace",
      });
      ops.push({
        kind: "warning",
        agent,
        message: `Subagent "${slug}" target ${targetPath} was not written by agup and would be overwritten; skipped. Use --force to replace it.`,
      });
      continue;
    }
    if (config.dryRun) {
      ops.push({
        kind: "change",
        agent,
        change: "subagent",
        target: targetPath,
        sources: [sourcePath],
        linkDest: null,
        changed: wouldChangeFile(targetPath, content),
        dryRun: true,
      });
      continue;
    }
    const changed = writeFileIfChanged(targetPath, content);
    addToManifest(manifestPath, targetPath);
    ops.push({ kind: "manifest", agent, path: targetPath });
    ops.push({
      kind: "change",
      agent,
      change: "subagent",
      target: targetPath,
      sources: [sourcePath],
      linkDest: null,
      changed,
      dryRun: false,
    });
  }
  removeStaleGlobalSubagents(
    adapter,
    targetDir,
    currentTargets,
    config,
    ops,
    manifestPath,
  );
}

function removeStaleGlobalSubagents(
  adapter: AgentAdapter,
  targetDir: string,
  currentTargets: Set<string>,
  config: SyncConfig,
  ops: SyncOp[],
  manifestPath: string,
): void {
  const prefix = `${targetDir}/`;
  const manifest = readManifest(manifestPath);
  const remaining = manifest.files.filter((targetPath) => {
    if (!targetPath.startsWith(prefix)) return true;
    if (currentTargets.has(targetPath)) return true;
    if (config.dryRun) {
      ops.push({
        kind: "change",
        agent: adapter.name,
        change: "subagent",
        target: targetPath,
        sources: [],
        linkDest: null,
        changed: existsSync(targetPath),
        dryRun: true,
      });
    } else if (existsSync(targetPath)) {
      unlinkSync(targetPath);
      // Nested layouts (e.g. antigravity's slug/agent.md) leave an empty
      // parent directory after the file is removed; clean it up.
      const parent = dirname(targetPath);
      if (parent !== targetDir && parent.startsWith(prefix)) {
        try {
          rmdirSync(parent);
        } catch {
          // Non-empty or already gone — fine either way.
        }
      }
      ops.push({
        kind: "change",
        agent: adapter.name,
        change: "subagent",
        target: targetPath,
        sources: [],
        linkDest: null,
        changed: true,
        dryRun: false,
      });
    }
    return false;
  });
  if (!config.dryRun && remaining.length !== manifest.files.length) {
    writeManifest(manifestPath, { files: remaining });
  }
}
