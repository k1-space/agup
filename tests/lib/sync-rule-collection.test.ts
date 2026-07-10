import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync } from "fs";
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

  it("warns when a rules source dir the adapter expects is absent", () => {
    using fix = useFixture(["claude"]);
    mkdirSync(join(fix.agentsHome, "base", "subagents"), { recursive: true });

    const result = runSync(fix.config);

    expect(result.warnings.some((w) => w.includes("rules"))).toBe(true);
  });

  it("stays silent when every expected source dir exists but is intentionally empty", () => {
    using fix = useFixture(["claude"]);
    mkdirSync(join(fix.agentsHome, "base", "rules"), { recursive: true });
    mkdirSync(join(fix.agentsHome, "base", "subagents"), { recursive: true });
    mkdirSync(join(fix.agentsHome, "claude", "rules"), { recursive: true });

    const result = runSync(fix.config);

    expect(result.warnings).toEqual([]);
  });
});

describe("collectRulePaths — nested rule files (#97)", () => {
  it("includes a rule file nested under a rules subdirectory in the composed output", () => {
    using fix = useFixture(["codex"]);
    mkdirSync(join(fix.agentsHome, "base", "rules", "sub"), { recursive: true });
    writeFileSync(
      join(fix.agentsHome, "base", "rules", "sub", "nested.rules.md"),
      "# nested\nRULEMARKER\n",
    );

    runSync(fix.config);

    const composed = readFileSync(fix.codexCacheFile, "utf8");
    expect(composed).toContain("RULEMARKER");
  });
});
