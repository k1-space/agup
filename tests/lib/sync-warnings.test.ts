import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, statSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { runSync } from "../../src/lib/sync";

function useCodexFixture(baseInstructions: string) {
  const base = mkdtempSync(join(tmpdir(), "agup-sync-warn-"));
  const agentsHome = join(base, "agents");
  const cacheDir = join(base, "cache");
  const homeDir = join(base, "home");
  const stateDir = join(base, "state");
  const codexHome = join(base, "codex");

  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), baseInstructions);

  // Pin CODEX_HOME into the sandbox so the override-shadow check resolves inside
  // the fixture regardless of an ambient CODEX_HOME on the runner.
  const priorCodexHome = process.env.CODEX_HOME;
  process.env.CODEX_HOME = codexHome;

  return {
    agentsHome,
    cacheDir,
    homeDir,
    stateDir,
    codexHome,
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
      if (priorCodexHome === undefined) delete process.env.CODEX_HOME;
      else process.env.CODEX_HOME = priorCodexHome;
      rmSync(base, { recursive: true });
    },
  };
}

// Compose wraps the base instructions with a fixed prefix (sentinel + provenance
// path) whose length varies per temp dir, so calibrate the overhead from a probe
// run, then size the base so the composed AGENTS.md lands on an exact byte count.
function runAtComposedBytes(
  fix: ReturnType<typeof useCodexFixture>,
  composedBytes: number,
): ReturnType<typeof runSync> {
  const instructionsPath = join(fix.agentsHome, "base", "instructions.md");
  const composedPath = join(fix.cacheDir, "codex", "AGENTS.md");
  writeFileSync(instructionsPath, "x");
  runSync(fix.config);
  const overhead = statSync(composedPath).size - 1;
  writeFileSync(instructionsPath, "x".repeat(composedBytes - overhead));
  return runSync(fix.config);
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

  it("warns when composed Codex AGENTS.md is exactly at the 90% byte threshold", () => {
    using fix = useCodexFixture("x");
    const result = runAtComposedBytes(fix, 29491);
    expect(result.warnings.some((w) => w.includes("32768"))).toBe(true);
  });

  it("no byte-budget warning when composed Codex AGENTS.md is one byte below the threshold", () => {
    using fix = useCodexFixture("x");
    const result = runAtComposedBytes(fix, 29490);
    expect(result.warnings.some((w) => w.includes("32768"))).toBe(false);
  });

  it("byte-budget warning does not block: cache file still written", () => {
    using fix = useCodexFixture("x".repeat(30000));
    const result = runSync(fix.config);
    expect(result.changed).toContain(join(fix.cacheDir, "codex", "AGENTS.md"));
  });

  it("override-shadow warning names CODEX_HOME when AGENTS.override.md exists at the Codex home", () => {
    using fix = useCodexFixture("# small");
    mkdirSync(fix.codexHome, { recursive: true });
    writeFileSync(join(fix.codexHome, "AGENTS.override.md"), "# shadow");
    const result = runSync(fix.config);
    const warning = result.warnings.find((w) => w.includes("AGENTS.override.md"));
    expect(warning).toContain("CODEX_HOME");
  });

  it("no override-shadow warning when AGENTS.override.md is absent", () => {
    using fix = useCodexFixture("# small");
    const result = runSync(fix.config);
    expect(result.warnings.some((w) => w.includes("AGENTS.override.md"))).toBe(false);
  });

  it("override-shadow warning does not block: cache file still written", () => {
    using fix = useCodexFixture("# small");
    mkdirSync(fix.codexHome, { recursive: true });
    writeFileSync(join(fix.codexHome, "AGENTS.override.md"), "# shadow");
    const result = runSync(fix.config);
    expect(result.changed).toContain(join(fix.cacheDir, "codex", "AGENTS.md"));
  });
});
