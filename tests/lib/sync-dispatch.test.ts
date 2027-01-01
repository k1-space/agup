import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { runSync } from "../../src/lib/sync";

function useFixture() {
  const base = mkdtempSync(join(tmpdir(), "agup-sync-dispatch-"));
  const agentsHome = join(base, "agents");
  const cacheDir = join(base, "cache");
  const homeDir = join(base, "home");
  const stateDir = join(base, "state");

  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  mkdirSync(join(homeDir, ".claude"), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), "# base");

  return {
    agentsHome,
    cacheDir,
    homeDir,
    stateDir,
    [Symbol.dispose]() {
      rmSync(base, { recursive: true });
    },
  };
}

function makeConfig(fix: ReturnType<typeof useFixture>) {
  return {
    agentsHome: fix.agentsHome,
    cacheDir: fix.cacheDir,
    homeDir: fix.homeDir,
    stateDir: fix.stateDir,
    dryRun: false,
    force: false,
    agents: new Array<string>(),
    now: "2026-01-01T00:00:00.000Z",
  };
}

describe("runSync — per-adapter isolation", () => {
  it("a malformed Claude settings source still lets Codex and Antigravity sync", () => {
    using fix = useFixture();
    // Malformed canonical source: serializeOwnedSettings parses it and throws
    // before Claude's own settings write completes.
    mkdirSync(join(fix.agentsHome, "claude"), { recursive: true });
    writeFileSync(join(fix.agentsHome, "claude", "settings.json"), "not json");

    runSync(makeConfig(fix));

    const codexCache = join(fix.cacheDir, "codex", "AGENTS.md");
    const antigravityCache = join(fix.cacheDir, "antigravity", "AGENTS.md");
    expect(existsSync(codexCache)).toBe(true);
    expect(existsSync(antigravityCache)).toBe(true);
  });

  it("reports the malformed-adapter failure for Claude only", () => {
    using fix = useFixture();
    mkdirSync(join(fix.agentsHome, "claude"), { recursive: true });
    writeFileSync(join(fix.agentsHome, "claude", "settings.json"), "not json");

    const result = runSync(makeConfig(fix));

    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain("claude");
  });
});
