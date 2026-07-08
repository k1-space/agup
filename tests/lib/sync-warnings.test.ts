import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { runSync } from "../../src/lib/sync";

function useCodexFixture(baseInstructions: string) {
  const base = mkdtempSync(join(tmpdir(), "agup-sync-warn-"));
  const agentsHome = join(base, "agents");
  const cacheDir = join(base, "cache");
  const homeDir = join(base, "home");
  const stateDir = join(base, "state");

  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), baseInstructions);

  return {
    agentsHome,
    cacheDir,
    homeDir,
    stateDir,
    config: {
      agentsHome,
      cacheDir,
      homeDir,
      stateDir,
      dryRun: false,
      force: false,
      agents: ["codex"],
    },
    [Symbol.dispose]() {
      rmSync(base, { recursive: true });
    },
  };
}

describe("runSync — Codex guardrail warnings", () => {
  it("warns when composed Codex AGENTS.md reaches 90% of the byte budget", () => {
    using fix = useCodexFixture("x".repeat(30000));
    const result = runSync(fix.config);
    expect(result.warnings.some((w) => w.includes("32768"))).toBe(true);
  });

  it("no byte-budget warning when composed Codex AGENTS.md is well under budget", () => {
    using fix = useCodexFixture("# small");
    const result = runSync(fix.config);
    expect(result.warnings.some((w) => w.includes("32768"))).toBe(false);
  });

  it("byte-budget warning does not block: cache file still written", () => {
    using fix = useCodexFixture("x".repeat(30000));
    const result = runSync(fix.config);
    expect(result.changed).toContain(join(fix.cacheDir, "codex", "AGENTS.md"));
  });
});
