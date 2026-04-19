import { describe, it, expect } from "bun:test";
import { spawnSync } from "child_process";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, existsSync, readFileSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { sync } from "../src/commands/sync";
import { overlay } from "../src/commands/overlay";
import { clean } from "../src/commands/clean";
import { runOverlay } from "../src/lib/overlay";
import { runSync } from "../src/lib/sync";
import { pathToSlug } from "../src/lib/slug";
import { addToManifest } from "../src/lib/manifest";

const bin = join(import.meta.dir, "../bin/agup");

function useTmpDir() {
  const dir = mkdtempSync(join(tmpdir(), "agup-smoke-"));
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
  mkdirSync(join(home, "overrides"), { recursive: true });
  mkdirSync(join(home, "settings"), { recursive: true });
  writeFileSync(join(home, "base", "instructions.md"), "# base");
  writeFileSync(join(home, "claude", "instructions.md"), "# claude");
  writeFileSync(join(home, "overrides", "claude.md"), "# global override");
  writeFileSync(
    join(home, "settings", "claude.json"),
    JSON.stringify({ permissions: { allow: ["Bash(ls:*)"] } }),
  );
  return home;
}

function makeRepoDir(base: string): string {
  const repo = join(base, "repo");
  mkdirSync(join(repo, ".git", "info"), { recursive: true });
  writeFileSync(join(repo, ".git", "info", "exclude"), "");
  return repo;
}

describe("agup CLI binary", () => {
  it("--version exits 0 and prints version", () => {
    const result = spawnSync(bin, ["--version"]);
    expect(result.status).toBe(0);
    expect(result.stdout.toString().trim()).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("unknown command exits nonzero", () => {
    const result = spawnSync(bin, ["notacommand"]);
    expect(result.status).not.toBe(0);
  });

  it("--help exits 0 and mentions sync", () => {
    const result = spawnSync(bin, ["--help"]);
    expect(result.status).toBe(0);
    expect(result.stdout.toString()).toContain("sync");
  });
});

describe("smoke — sync → overlay → clean full cycle", () => {
  it("sync writes composed CLAUDE.md in cache and symlinks it", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const cacheDir = join(tmp.dir, "cache");
    const homeDir = join(tmp.dir, "home");
    const stateDir = join(tmp.dir, "state");

    sync([], { agentsHome, cacheDir, homeDir, stateDir });

    const cacheFile = join(cacheDir, "claude", "CLAUDE.md");
    expect(existsSync(cacheFile)).toBe(true);
    expect(readFileSync(cacheFile, "utf8")).toContain("# agup: composed");
  });

  it("sync writes managed-files manifest", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const cacheDir = join(tmp.dir, "cache");
    const homeDir = join(tmp.dir, "home");
    const stateDir = join(tmp.dir, "state");

    sync([], { agentsHome, cacheDir, homeDir, stateDir });

    expect(existsSync(join(stateDir, "managed-files.json"))).toBe(true);
  });

  it("sync is idempotent — second run reports zero changes", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const cacheDir = join(tmp.dir, "cache");
    const homeDir = join(tmp.dir, "home");
    const stateDir = join(tmp.dir, "state");

    sync([], { agentsHome, cacheDir, homeDir, stateDir });
    const result = sync([], { agentsHome, cacheDir, homeDir, stateDir });

    expect(result.changed.length).toBe(0);
  });

  it("overlay writes CLAUDE.local.md", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const repoDir = makeRepoDir(tmp.dir);

    overlay(["--home", agentsHome], repoDir);

    expect(existsSync(join(repoDir, "CLAUDE.local.md"))).toBe(true);
  });

  it("overlay writes .claude/settings.local.json", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const repoDir = makeRepoDir(tmp.dir);

    overlay(["--home", agentsHome], repoDir);

    expect(existsSync(join(repoDir, ".claude", "settings.local.json"))).toBe(true);
  });

  it("overlay adds CLAUDE.local.md and settings.local.json to .git/info/exclude", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const repoDir = makeRepoDir(tmp.dir);

    overlay(["--home", agentsHome], repoDir);

    const exclude = readFileSync(join(repoDir, ".git", "info", "exclude"), "utf8");
    expect(exclude).toContain("CLAUDE.local.md");
    expect(exclude).toContain(".claude/settings.local.json");
  });

  it("overlay leaves no tracked-file changes in repo", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const repoDir = makeRepoDir(tmp.dir);

    overlay(["--home", agentsHome], repoDir);

    const result = spawnSync("git", ["status", "--porcelain"], { cwd: repoDir });
    expect(result.stdout.toString().trim()).toBe("");
  });

  it("clean --repo removes overlay files and strips exclude block", async () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const repoDir = makeRepoDir(tmp.dir);
    const stateDir = join(tmp.dir, "state");

    runOverlay({ agentsHome, repoDir, stateDir, dryRun: false, tools: ["claude"] });
    await clean(["--repo", repoDir], { stateDir });

    expect(existsSync(join(repoDir, "CLAUDE.local.md"))).toBe(false);
    expect(existsSync(join(repoDir, ".claude", "settings.local.json"))).toBe(false);
    const slug = pathToSlug(repoDir);
    const exclude = readFileSync(join(repoDir, ".git", "info", "exclude"), "utf8");
    expect(exclude).not.toContain(`# agup begin ${slug}`);
  });

  it("clean --global removes sync files", async () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const cacheDir = join(tmp.dir, "cache");
    const homeDir = join(tmp.dir, "home");
    const stateDir = join(tmp.dir, "state");

    runSync({
      agentsHome,
      cacheDir,
      homeDir,
      stateDir,
      dryRun: false,
      force: false,
      agents: [],
    });
    await clean(["--global"], { stateDir });

    const cacheFile = join(cacheDir, "claude", "CLAUDE.md");
    expect(existsSync(cacheFile)).toBe(false);
  });

  it("hand-edited file without sentinel survives clean", async () => {
    using tmp = useTmpDir();
    const repoDir = makeRepoDir(tmp.dir);
    const stateDir = join(tmp.dir, "state");
    const filePath = join(repoDir, "CLAUDE.local.md");
    writeFileSync(filePath, "# hand-written\n");
    addToManifest(join(stateDir, "managed-files.json"), filePath);

    await clean(["--repo", repoDir], { stateDir });

    expect(existsSync(filePath)).toBe(true);
    expect(readFileSync(filePath, "utf8")).toBe("# hand-written\n");
  });
});
