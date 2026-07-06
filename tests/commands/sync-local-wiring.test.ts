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
