import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { sync } from "../../src/commands/sync";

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
  mkdirSync(join(home, "base", "rules"), { recursive: true });
  mkdirSync(join(home, "claude", "rules"), { recursive: true });
  writeFileSync(join(home, "base", "instructions.md"), "# base");
  writeFileSync(join(home, "claude", "instructions.md"), "# claude");
  return home;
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
    const cacheDir = join(tmp.dir, "cache");
    const homeDir = join(tmp.dir, "home");

    sync(["--home", agentsHome], { stateDir, cacheDir, homeDir });
    const cacheFile = join(cacheDir, "claude", "CLAUDE.md");
    expect(existsSync(cacheFile)).toBe(true);
  });

  it("AGENTS_HOME env reaches runSync", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const stateDir = join(tmp.dir, "state");
    const cacheDir = join(tmp.dir, "cache");
    const homeDir = join(tmp.dir, "home");

    withEnv(agentsHome, () => {
      sync([], { stateDir, cacheDir, homeDir });
    });

    const cacheFile = join(cacheDir, "claude", "CLAUDE.md");
    expect(existsSync(cacheFile)).toBe(true);
  });
});

describe("sync --local", () => {
  it("routes --local to syncLocal — creates .claude/rules/ files", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const projectRoot = join(tmp.dir, "project");
    mkdirSync(join(projectRoot, ".git", "info"), { recursive: true });
    writeFileSync(join(projectRoot, ".git", "info", "exclude"), "");
    writeFileSync(join(agentsHome, "base", "rules", "test.md"), "# Test rule");

    sync(["--local", "--home", agentsHome, "--project", projectRoot], {});

    expect(existsSync(join(projectRoot, ".claude", "rules", "agup-test.md"))).toBe(true);
  });

  it("--local --dry-run does not write files", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const projectRoot = join(tmp.dir, "project");
    mkdirSync(join(projectRoot, ".git", "info"), { recursive: true });
    writeFileSync(join(projectRoot, ".git", "info", "exclude"), "");
    writeFileSync(join(agentsHome, "base", "rules", "test.md"), "# Test rule");

    sync(["--local", "--dry-run", "--home", agentsHome, "--project", projectRoot], {});

    expect(existsSync(join(projectRoot, ".claude", "rules", "agup-test.md"))).toBe(false);
  });
});
