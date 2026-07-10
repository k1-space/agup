import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { runSync } from "../../src/lib/sync";

function useFixture(agents: string[]) {
  const base = mkdtempSync(join(tmpdir(), "agup-rule-collection-nested-"));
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
