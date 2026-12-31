import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { runSync } from "../../src/lib/sync";

function useFixture() {
  const base = mkdtempSync(join(tmpdir(), "agup-subagent-dupes-"));
  const agentsHome = join(base, "agents");
  const cacheDir = join(base, "cache");
  const homeDir = join(base, "home");
  const stateDir = join(base, "state");

  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), "# base");

  return {
    agentsHome,
    claudeSubagentFile: join(homeDir, ".claude", "agents", "reviewer.md"),
    config: {
      agentsHome,
      cacheDir,
      homeDir,
      stateDir,
      dryRun: false,
      force: false,
      now: "2026-01-01T00:00:00.000Z",
      agents: ["claude"],
    },
    [Symbol.dispose]() {
      rmSync(base, { recursive: true });
    },
  };
}

describe("materializeGlobalSubagents — duplicate leaf names under nested dirs (#97)", () => {
  it("errors when two nested subagent files share an agent name", () => {
    using fix = useFixture();
    mkdirSync(join(fix.agentsHome, "base", "subagents", "team-a"), {
      recursive: true,
    });
    mkdirSync(join(fix.agentsHome, "base", "subagents", "team-b"), {
      recursive: true,
    });
    writeFileSync(
      join(fix.agentsHome, "base", "subagents", "team-a", "reviewer.md"),
      "---\nname: reviewer\ndescription: team A reviewer\n---\nTeam A body.\n",
    );
    writeFileSync(
      join(fix.agentsHome, "base", "subagents", "team-b", "reviewer.md"),
      "---\nname: reviewer\ndescription: team B reviewer\n---\nTeam B body.\n",
    );

    const result = runSync(fix.config);

    expect(
      result.errors.some((error) =>
        error.includes('duplicate name "reviewer"'),
      ),
    ).toBe(true);
  });

  it("errors when two nested subagent files share a target filename", () => {
    using fix = useFixture();
    mkdirSync(join(fix.agentsHome, "base", "subagents", "team-a"), {
      recursive: true,
    });
    mkdirSync(join(fix.agentsHome, "base", "subagents", "team-b"), {
      recursive: true,
    });
    writeFileSync(
      join(fix.agentsHome, "base", "subagents", "team-a", "reviewer.md"),
      "---\nname: alpha\ndescription: team A reviewer\n---\nTeam A body.\n",
    );
    writeFileSync(
      join(fix.agentsHome, "base", "subagents", "team-b", "reviewer.md"),
      "---\nname: beta\ndescription: team B reviewer\n---\nTeam B body.\n",
    );

    const result = runSync(fix.config);

    expect(
      result.errors.some((error) => error.includes("duplicate target")),
    ).toBe(true);
  });

  it("still writes one file for the duplicated slug rather than dropping it entirely", () => {
    using fix = useFixture();
    mkdirSync(join(fix.agentsHome, "base", "subagents", "team-a"), {
      recursive: true,
    });
    mkdirSync(join(fix.agentsHome, "base", "subagents", "team-b"), {
      recursive: true,
    });
    writeFileSync(
      join(fix.agentsHome, "base", "subagents", "team-a", "reviewer.md"),
      "---\nname: reviewer\ndescription: team A reviewer\n---\nTeam A body.\n",
    );
    writeFileSync(
      join(fix.agentsHome, "base", "subagents", "team-b", "reviewer.md"),
      "---\nname: reviewer\ndescription: team B reviewer\n---\nTeam B body.\n",
    );

    runSync(fix.config);

    expect(existsSync(fix.claudeSubagentFile)).toBe(true);
  });
});
