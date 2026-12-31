import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { runSync } from "../../src/lib/sync";

function makeFixture() {
  const base = mkdtempSync(join(tmpdir(), "agup-sync-warn-dedup-"));
  const agentsHome = join(base, "agents");
  const cacheDir = join(base, "cache");
  const homeDir = join(base, "home");
  const stateDir = join(base, "state");

  mkdirSync(join(agentsHome, "base"), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), "# base");

  return {
    config: {
      agentsHome,
      cacheDir,
      homeDir,
      stateDir,
      dryRun: false,
      force: false,
      now: "2026-01-01T00:00:00.000Z",
      agents: new Array<string>(),
    },
    [Symbol.dispose]() {
      rmSync(base, { recursive: true });
    },
  };
}

describe("runSync — shared missing-dir warning dedup", () => {
  it("warns exactly once per shared source when both base/rules and base/subagents are missing", () => {
    using fix = makeFixture();

    const result = runSync(fix.config);

    const ruleMatches = result.warnings.filter((w) =>
      w.includes("Rules directory"),
    );
    const subagentMatches = result.warnings.filter((w) =>
      w.includes("Subagents directory"),
    );
    expect(ruleMatches).toHaveLength(1);
    expect(subagentMatches).toHaveLength(1);
  });

  it("emits no missing-dir warnings once base/rules and base/subagents exist", () => {
    using fix = makeFixture();
    mkdirSync(join(fix.config.agentsHome, "base", "rules"), {
      recursive: true,
    });
    mkdirSync(join(fix.config.agentsHome, "base", "subagents"), {
      recursive: true,
    });

    const result = runSync(fix.config);

    expect(
      result.warnings.some(
        (w) => w.includes("directory") && w.includes("missing"),
      ),
    ).toBe(false);
  });
});
