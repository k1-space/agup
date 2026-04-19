import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { sync } from "../../src/commands/sync";
import { overlay } from "../../src/commands/overlay";

function useTmpDir() {
  const dir = mkdtempSync(join(tmpdir(), "agup-wiring-"));
  return {
    dir,
    [Symbol.dispose]() {
      rmSync(dir, { recursive: true });
    },
  };
}

function makeAgentsHome(base: string): string {
  const home = join(base, "agents");
  mkdirSync(join(home, "overrides"), { recursive: true });
  mkdirSync(join(home, "settings"), { recursive: true });
  writeFileSync(join(home, "overrides", "claude.md"), "# claude override");
  writeFileSync(join(home, "settings", "claude.json"), JSON.stringify({}));
  return home;
}

function makeRepoDir(base: string): string {
  const repo = join(base, "repo");
  mkdirSync(join(repo, ".git", "info"), { recursive: true });
  writeFileSync(join(repo, ".git", "info", "exclude"), "");
  return repo;
}

function withEnv(value: string | undefined, fn: () => void): void {
  const original = process.env["AGENTS_HOME"];
  if (value === undefined) {
    delete process.env["AGENTS_HOME"];
  } else {
    process.env["AGENTS_HOME"] = value;
  }
  try {
    fn();
  } finally {
    if (original === undefined) {
      delete process.env["AGENTS_HOME"];
    } else {
      process.env["AGENTS_HOME"] = original;
    }
  }
}

describe("sync — AGENTS_HOME wiring", () => {
  it("--home flag reaches runSync — uses specified agents home", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const stateDir = join(tmp.dir, "state");
    const claudeDir = join(tmp.dir, "claude");

    sync(["--home", agentsHome, "--dry-run"], { stateDir, claudeDir });

    // dry-run uses the agents home — no error means it resolved correctly
    // Verify by running non-dry and checking CLAUDE.md was sourced from the right home
    sync(["--home", agentsHome], { stateDir, claudeDir });
    const content = require("fs").readFileSync(join(claudeDir, "CLAUDE.md"), "utf8");
    expect(content).toContain("@~/.config/agents/overrides/claude.md");
  });

  it("AGENTS_HOME env reaches runSync", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const stateDir = join(tmp.dir, "state");
    const claudeDir = join(tmp.dir, "claude");

    withEnv(agentsHome, () => {
      sync([], { stateDir, claudeDir });
    });

    expect(existsSync(join(claudeDir, "CLAUDE.md"))).toBe(true);
  });
});

describe("overlay — AGENTS_HOME wiring", () => {
  it("--home flag reaches runOverlay", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const repoDir = makeRepoDir(tmp.dir);

    overlay(["--home", agentsHome], repoDir);

    expect(existsSync(join(repoDir, "CLAUDE.local.md"))).toBe(true);
  });

  it("AGENTS_HOME env reaches runOverlay", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const repoDir = makeRepoDir(tmp.dir);

    withEnv(agentsHome, () => {
      overlay([], repoDir);
    });

    expect(existsSync(join(repoDir, "CLAUDE.local.md"))).toBe(true);
  });
});
