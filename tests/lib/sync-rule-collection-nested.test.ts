import { describe, it, expect } from "bun:test";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  mkdirSync,
  readFileSync,
} from "fs";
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
      now: "2026-01-01T00:00:00.000Z",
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
    mkdirSync(join(fix.agentsHome, "base", "rules", "sub"), {
      recursive: true,
    });
    writeFileSync(
      join(fix.agentsHome, "base", "rules", "sub", "nested.rules.md"),
      "# nested\nRULEMARKER\n",
    );

    runSync(fix.config);

    const composed = readFileSync(fix.codexCacheFile, "utf8");
    expect(composed).toContain("RULEMARKER");
  });

  it("composes rule files in sorted path order regardless of directory-entry order", () => {
    using fix = useFixture(["codex"]);
    mkdirSync(join(fix.agentsHome, "base", "rules", "sub-a"), {
      recursive: true,
    });
    mkdirSync(join(fix.agentsHome, "base", "rules", "sub-b"), {
      recursive: true,
    });
    writeFileSync(
      join(fix.agentsHome, "base", "rules", "z.rules.md"),
      "# z\nZMARK\n",
    );
    writeFileSync(
      join(fix.agentsHome, "base", "rules", "a.rules.md"),
      "# a\nAMARK\n",
    );
    writeFileSync(
      join(fix.agentsHome, "base", "rules", "sub-b", "inner.rules.md"),
      "# subb\nSUBBMARK\n",
    );
    writeFileSync(
      join(fix.agentsHome, "base", "rules", "sub-a", "inner.rules.md"),
      "# suba\nSUBAMARK\n",
    );

    runSync(fix.config);

    const composed = readFileSync(fix.codexCacheFile, "utf8");
    const markerOrder = ["AMARK", "SUBAMARK", "SUBBMARK", "ZMARK"].map(
      (marker) => composed.indexOf(marker),
    );
    expect(markerOrder).toEqual([...markerOrder].sort((a, b) => a - b));
  });
});
