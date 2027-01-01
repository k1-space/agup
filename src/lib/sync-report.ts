import { homedir } from "os";
import { dirname, relative } from "path";
import { ADAPTERS } from "./adapter";
import type { SyncOp, SyncResult } from "./sync";

// quiet < default < verbose < debug. Each level is additive over the one
// before it; the printer decides which op detail surfaces at each.
export type SyncLevel = "quiet" | "default" | "verbose" | "debug";

// Resolved absolute roots, surfaced at verbose+ so a run is reproducible from
// its own output. `out` is the write root (home or --out); `manifest` is the
// state file agup appends managed targets to.
export type SyncRoots = {
  agentsHome: string;
  out: string;
  cache: string;
  manifest: string;
};

export type RenderOptions = {
  level: SyncLevel;
  dryRun: boolean;
  roots: SyncRoots;
  // Agents actually synced, in display order; needed so an unchanged agent
  // still shows an "(up to date)" line rather than vanishing.
  agents: string[];
};

// stdout carries the report body; stderr carries diagnostics. Warnings and
// errors go to stderr at every level (including quiet) so stdout stays a clean,
// scriptable channel and the two interleave inline on a terminal.
export type SyncReport = { stdout: string[]; stderr: string[] };

type ChangeOp = Extract<SyncOp, { kind: "change" }>;
type SkipOp = Extract<SyncOp, { kind: "skip" }>;
type AgentOnlyOp = Extract<SyncOp, { kind: "agentOnly" }>;
type ReadOp = Extract<SyncOp, { kind: "read" }>;
type ManifestOp = Extract<SyncOp, { kind: "manifest" }>;

function abbreviate(path: string): string {
  const home = homedir();
  if (path === home) return "~";
  if (path.startsWith(`${home}/`)) return `~${path.slice(home.length)}`;
  return path;
}

function col(keyword: string): string {
  return `  ${keyword.padEnd(9)}`;
}

function agentHomeDir(agent: string, out: string): string | null {
  const adapter = ADAPTERS.find((a) => a.name === agent);
  return adapter === undefined ? null : dirname(adapter.symlinkTarget(out));
}

function renderSources(op: ChangeOp, agentsHome: string): string {
  if (op.change === "instructions") {
    const [first, ...rest] = op.sources;
    const base = first === undefined ? "" : relative(agentsHome, first);
    // sources is [base, extension?, ...rules] in compose order; the extension
    // slot is only occupied when this adapter's extension file exists, so
    // detect it by position rather than counting it as a rule.
    const extensionPath = ADAPTERS.find(
      (a) => a.name === op.agent,
    )?.extensionInstructionsPath(agentsHome);
    const hasExtension =
      extensionPath !== undefined && rest[0] === extensionPath;
    const ruleCount = hasExtension ? rest.length - 1 : rest.length;
    const parts = [
      ...(hasExtension ? ["1 extension"] : []),
      ...(ruleCount > 0 ? [`${ruleCount} rules`] : []),
    ];
    return parts.length > 0 ? `${base} + ${parts.join(" + ")}` : base;
  }
  return op.sources.map((s) => relative(agentsHome, s)).join(", ");
}

function rootsBlock(roots: SyncRoots): string[] {
  return [
    "roots:",
    `  ${"AGENTS_HOME".padEnd(13)}${abbreviate(roots.agentsHome)}`,
    `  ${"out".padEnd(13)}${abbreviate(roots.out)}`,
    `  ${"cache".padEnd(13)}${abbreviate(roots.cache)}`,
    `  ${"manifest".padEnd(13)}${abbreviate(roots.manifest)}`,
  ];
}

function agentSection(
  agent: string,
  result: SyncResult,
  opts: RenderOptions,
): string[] {
  const { level, roots } = opts;
  const home = agentHomeDir(agent, roots.out);
  if (home === null) return [];
  const rel = (target: string): string => relative(home, target);

  const mine = result.ops.filter((o) => o.agent === agent);
  const changes = mine.filter((o): o is ChangeOp => o.kind === "change");
  const skips = mine.filter((o): o is SkipOp => o.kind === "skip");
  const agentOnly = mine.filter(
    (o): o is AgentOnlyOp => o.kind === "agentOnly",
  );
  const reads = mine.filter((o): o is ReadOp => o.kind === "read");
  const manifests = mine.filter((o): o is ManifestOp => o.kind === "manifest");
  const changedOps = changes.filter((c) => c.changed);

  const lines: string[] = [];
  const suffix =
    changedOps.length === 0 && skips.length === 0 ? "   (up to date)" : "";
  lines.push(`${agent} → ${abbreviate(home)}${suffix}`);

  if (level === "debug") {
    for (const r of reads) lines.push(`${col("read")}${abbreviate(r.path)}`);
  }

  for (const c of changes) {
    if (!c.changed && level !== "verbose" && level !== "debug") continue;
    const status = c.changed ? "changed" : "ok";
    let line = `${col(status)}${rel(c.target)}`;
    if (level === "verbose" || level === "debug") {
      line += `  ← ${renderSources(c, roots.agentsHome)}`;
    }
    lines.push(line);
    if (
      level === "debug" &&
      c.change === "instructions" &&
      c.linkDest !== null
    ) {
      for (const s of c.sources)
        lines.push(`${col("")}  · ${relative(roots.agentsHome, s)}`);
      lines.push(
        `${col("symlink")}${rel(c.target)} → ${abbreviate(c.linkDest)}`,
      );
    }
  }

  for (const a of agentOnly)
    lines.push(
      `${col("kept")}${rel(a.target)}  not managed by agup: ${a.settings.join(", ")}`,
    );

  if (level === "debug") {
    for (const m of manifests)
      lines.push(`${col("manifest")}${abbreviate(m.path)}`);
  }

  for (const s of skips)
    lines.push(`${col("skipped")}${rel(s.target)}  (${s.reason})`);

  return lines;
}

export function renderSyncReport(
  result: SyncResult,
  opts: RenderOptions,
): SyncReport {
  const stderr = [
    ...result.warnings.map((w) => `warning: ${w}`),
    ...result.errors.map((e) => `error: ${e}`),
  ];

  if (opts.level === "quiet") return { stdout: [], stderr };

  const stdout: string[] = [];
  if (opts.dryRun) stdout.push("dry-run: no files written");
  if (opts.level === "verbose" || opts.level === "debug")
    stdout.push(...rootsBlock(opts.roots));
  for (const agent of opts.agents)
    stdout.push(...agentSection(agent, result, opts));

  const changeCount = result.ops.filter(
    (o) => o.kind === "change" && o.changed,
  ).length;
  const skipCount = result.ops.filter((o) => o.kind === "skip").length;
  const warnCount = result.warnings.length;
  const changeWord = opts.dryRun ? "would change" : "changed";
  const lead = opts.dryRun ? "dry-run complete" : "sync complete";
  const warnLabel = warnCount === 1 ? "warning" : "warnings";
  stdout.push(
    `${lead} — ${changeCount} ${changeWord} · ${skipCount} skipped · ${warnCount} ${warnLabel}`,
  );

  return { stdout, stderr };
}
