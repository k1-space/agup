import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { runSync, type SyncConfig } from "../../src/lib/sync";
import { renderSyncReport, type SyncLevel } from "../../src/lib/sync-report";

const REVIEWER = `---\nname: reviewer\ndescription: Reviews the diff\n---\n# Reviewer\n`;

function useFixture(
  opts: { withSubagents?: boolean; withExtension?: boolean } = {},
) {
  const base = mkdtempSync(join(tmpdir(), "agup-report-"));
  const agentsHome = join(base, "agents");
  const cacheDir = join(base, "cache");
  const homeDir = join(base, "home");
  const stateDir = join(base, "state");

  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  mkdirSync(join(agentsHome, "claude", "rules"), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), "# base");
  writeFileSync(join(agentsHome, "base", "rules", "style.md"), "# style");
  if (opts.withExtension) {
    writeFileSync(
      join(agentsHome, "claude", "instructions.md"),
      "# claude extension",
    );
  }
  if (opts.withSubagents !== false) {
    mkdirSync(join(agentsHome, "base", "subagents"), { recursive: true });
    writeFileSync(
      join(agentsHome, "base", "subagents", "reviewer.md"),
      REVIEWER,
    );
  }

  const config: SyncConfig = {
    agentsHome,
    cacheDir,
    homeDir,
    stateDir,
    dryRun: false,
    force: false,
    agents: ["claude"],
    now: "2026-01-01T00:00:00.000Z",
  };
  return {
    config,
    roots: {
      agentsHome,
      out: homeDir,
      cache: cacheDir,
      manifest: join(stateDir, "managed-files.json"),
    },
    [Symbol.dispose]() {
      rmSync(base, { recursive: true });
    },
  };
}

function render(
  fix: ReturnType<typeof useFixture>,
  level: SyncLevel,
  dryRun = false,
) {
  const config = { ...fix.config, dryRun };
  const result = runSync(config);
  return renderSyncReport(result, {
    level,
    dryRun,
    roots: fix.roots,
    agents: ["claude"],
  });
}

describe("renderSyncReport", () => {
  it("default names the agent, lists changed files, and ends with one summary line", () => {
    using fix = useFixture();

    const { stdout } = render(fix, "default");

    expect(stdout[0]).toBe(`claude → ${fix.roots.out}/.claude`);
    expect(
      stdout.some((l) => l.includes("changed") && l.includes("CLAUDE.md")),
    ).toBe(true);
    expect(
      stdout.some(
        (l) => l.includes("changed") && l.includes("agents/reviewer.md"),
      ),
    ).toBe(true);
    expect(stdout.at(-1)).toMatch(
      /^sync complete — \d+ changed · \d+ skipped · \d+ warnings?$/,
    );
  });

  it("verbose adds source → target, unchanged files, and the resolved roots", () => {
    using fix = useFixture();
    runSync(fix.config); // prime so a second run reports the instruction unchanged

    const { stdout } = render(fix, "verbose");

    expect(stdout.some((l) => l.includes("AGENTS_HOME"))).toBe(true);
    expect(
      stdout.some(
        (l) => l.includes("CLAUDE.md") && l.includes("← base/instructions.md"),
      ),
    ).toBe(true);
    expect(stdout.some((l) => l.trimStart().startsWith("ok"))).toBe(true);
  });

  it("verbose counts an agent's extension file separately from rules", () => {
    using fix = useFixture({ withExtension: true });

    const { stdout } = render(fix, "verbose");

    const line = stdout.find((l) => l.includes("CLAUDE.md") && l.includes("←"));
    expect(line).toContain("+ 1 extension + 1 rules");
  });

  it("debug adds per-step reads, symlink resolution, and manifest appends", () => {
    using fix = useFixture();

    const { stdout } = render(fix, "debug");

    expect(
      stdout.some(
        (l) => l.includes("read") && l.includes("base/instructions.md"),
      ),
    ).toBe(true);
    expect(stdout.some((l) => l.includes("symlink") && l.includes("→"))).toBe(
      true,
    );
    expect(stdout.some((l) => l.includes("manifest"))).toBe(true);
  });

  it("quiet emits nothing on stdout and routes warnings to stderr", () => {
    using fix = useFixture({ withSubagents: false });

    const { stdout, stderr } = render(fix, "quiet");

    expect(stdout).toEqual([]);
    expect(stderr.some((l) => l.startsWith("warning:"))).toBe(true);
  });

  it("dry-run announces no writes and counts would-change files", () => {
    using fix = useFixture();

    const { stdout } = render(fix, "default", true);

    expect(stdout[0]).toBe("dry-run: no files written");
    expect(stdout.at(-1)).toMatch(/^dry-run complete — \d+ would change/);
  });

  it("marks an unchanged agent as up to date", () => {
    using fix = useFixture();
    runSync(fix.config);

    const { stdout } = render(fix, "default");

    expect(stdout[0]).toBe(`claude → ${fix.roots.out}/.claude   (up to date)`);
  });
});
