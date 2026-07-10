import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { runSync } from "../../src/lib/sync";

function useFixture(agents: string[]) {
  const base = mkdtempSync(join(tmpdir(), "agup-rule-collection-"));
  const agentsHome = join(base, "agents");
  const cacheDir = join(base, "cache");
  const homeDir = join(base, "home");
  const stateDir = join(base, "state");

  mkdirSync(join(agentsHome, "base"), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), "# base");

  return {
    agentsHome,
    cacheDir,
    codexCacheFile: join(cacheDir, "codex", "AGENTS.md"),
    config: {
      agentsHome,
      cacheDir,
      homeDir,
      stateDir,
      dryRun: false,
      force: false,
      agents,
    },
    [Symbol.dispose]() {
      rmSync(base, { recursive: true });
    },
  };
}

describe("collectRulePaths — missing vs empty source dirs (#91)", () => {
  it("warns when the base subagents source dir is absent", () => {
    using fix = useFixture(["claude"]);
    mkdirSync(join(fix.agentsHome, "base", "rules"), { recursive: true });

    const result = runSync(fix.config);

    expect(result.warnings.some((w) => w.includes("subagents"))).toBe(true);
  });

  it("hints at the legacy base/agents dir name when it is present instead of base/subagents", () => {
    using fix = useFixture(["claude"]);
    mkdirSync(join(fix.agentsHome, "base", "rules"), { recursive: true });
    mkdirSync(join(fix.agentsHome, "base", "agents"), { recursive: true });

    const result = runSync(fix.config);

    const warning = result.warnings.find((w) => w.includes("subagents"));
    expect(warning).toContain("base/agents");
  });

  it("warns when base/rules is absent", () => {
    using fix = useFixture(["claude"]);
    mkdirSync(join(fix.agentsHome, "base", "subagents"), { recursive: true });

    const result = runSync(fix.config);

    expect(result.warnings.some((w) => w.includes("rules"))).toBe(true);
  });

  it("stays silent on a realistic healthy setup with no per-agent overlay dirs", () => {
    using fix = useFixture([]);
    mkdirSync(join(fix.agentsHome, "base", "rules"), { recursive: true });
    mkdirSync(join(fix.agentsHome, "base", "subagents"), { recursive: true });

    const result = runSync(fix.config);

    expect(result.warnings).toEqual([]);
  });

  it("never warns about a missing per-agent overlay dir, even when other sources are missing too", () => {
    using fix = useFixture(["claude"]);

    const result = runSync(fix.config);

    expect(result.warnings.some((w) => w.includes("claude/rules"))).toBe(false);
  });
});
