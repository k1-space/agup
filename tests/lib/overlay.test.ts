import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { runOverlay } from "../../src/lib/overlay";
import { pathToSlug } from "../../src/lib/slug";

const SLUG_PREFIX = "# agup:";

function useTmpDir() {
  const dir = mkdtempSync(join(tmpdir(), "agup-overlay-"));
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

describe("runOverlay — Claude", () => {
  it("writes CLAUDE.local.md with sentinel", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const repoDir = makeRepoDir(tmp.dir);
    runOverlay({
      agentsHome,
      repoDir,
      stateDir: join(tmp.dir, "state"),
      dryRun: false,
      tools: ["claude"],
    });
    const content = readFileSync(join(repoDir, "CLAUDE.local.md"), "utf8");
    expect(content.startsWith(SLUG_PREFIX)).toBe(true);
    expect(content).toContain("@~/.config/agents/overrides/claude.md");
  });

  it("writes .claude/settings.local.json with agup sentinel key", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const repoDir = makeRepoDir(tmp.dir);
    const slug = pathToSlug(repoDir);
    runOverlay({
      agentsHome,
      repoDir,
      stateDir: join(tmp.dir, "state"),
      dryRun: false,
      tools: ["claude"],
    });
    const settings = JSON.parse(
      readFileSync(join(repoDir, ".claude", "settings.local.json"), "utf8"),
    );
    expect(settings["//"]).toBe(`agup: ${slug}`);
  });

  it("writes .claude/settings.local.json with merged settings", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const repoDir = makeRepoDir(tmp.dir);
    runOverlay({
      agentsHome,
      repoDir,
      stateDir: join(tmp.dir, "state"),
      dryRun: false,
      tools: ["claude"],
    });
    const settings = JSON.parse(
      readFileSync(join(repoDir, ".claude", "settings.local.json"), "utf8"),
    );
    expect(settings.permissions.allow).toContain("Bash(ls:*)");
  });

  it("skips existing files without agup sentinel", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const repoDir = makeRepoDir(tmp.dir);
    writeFileSync(join(repoDir, "CLAUDE.local.md"), "# hand-written");
    const result = runOverlay({
      agentsHome,
      repoDir,
      stateDir: join(tmp.dir, "state"),
      dryRun: false,
      tools: ["claude"],
    });
    expect(result.skipped).toContain(join(repoDir, "CLAUDE.local.md"));
    expect(readFileSync(join(repoDir, "CLAUDE.local.md"), "utf8")).toBe("# hand-written");
  });

  it("adds generated files to .git/info/exclude", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const repoDir = makeRepoDir(tmp.dir);
    runOverlay({
      agentsHome,
      repoDir,
      stateDir: join(tmp.dir, "state"),
      dryRun: false,
      tools: ["claude"],
    });
    const exclude = readFileSync(join(repoDir, ".git", "info", "exclude"), "utf8");
    expect(exclude).toContain("CLAUDE.local.md");
    expect(exclude).toContain(".claude/settings.local.json");
  });

  it("dry-run writes nothing but lists actions", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const repoDir = makeRepoDir(tmp.dir);
    const result = runOverlay({
      agentsHome,
      repoDir,
      stateDir: join(tmp.dir, "state"),
      dryRun: true,
      tools: ["claude"],
    });
    expect(existsSync(join(repoDir, "CLAUDE.local.md"))).toBe(false);
    expect(result.actions).toContain(`WRITE ${join(repoDir, "CLAUDE.local.md")}`);
    expect(result.actions).toContain(`WRITE ${join(repoDir, ".claude", "settings.local.json")}`);
    expect(result.actions.some((a) => a.startsWith("EXCLUDE"))).toBe(true);
  });

  it("re-run is idempotent — no duplicate exclude entries", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const repoDir = makeRepoDir(tmp.dir);
    runOverlay({
      agentsHome,
      repoDir,
      stateDir: join(tmp.dir, "state"),
      dryRun: false,
      tools: ["claude"],
    });
    runOverlay({
      agentsHome,
      repoDir,
      stateDir: join(tmp.dir, "state"),
      dryRun: false,
      tools: ["claude"],
    });
    const exclude = readFileSync(join(repoDir, ".git", "info", "exclude"), "utf8");
    const count = exclude.split("CLAUDE.local.md").length - 1;
    expect(count).toBe(1);
  });

  it("uses per-project override when present", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const repoDir = makeRepoDir(tmp.dir);
    const slug = pathToSlug(repoDir);
    const projOverrideDir = join(agentsHome, "projects", slug, "overrides");
    mkdirSync(projOverrideDir, { recursive: true });
    writeFileSync(join(projOverrideDir, "claude.md"), "# project override");
    runOverlay({
      agentsHome,
      repoDir,
      stateDir: join(tmp.dir, "state"),
      dryRun: false,
      tools: ["claude"],
    });
    const content = readFileSync(join(repoDir, "CLAUDE.local.md"), "utf8");
    expect(content).toContain(`@~/.config/agents/projects/${slug}/overrides/claude.md`);
  });

  it("records managed files in manifest", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const repoDir = makeRepoDir(tmp.dir);
    const stateDir = join(tmp.dir, "state");
    runOverlay({ agentsHome, repoDir, stateDir, dryRun: false, tools: ["claude"] });
    const manifest = JSON.parse(readFileSync(join(stateDir, "managed-files.json"), "utf8"));
    expect(manifest.files).toContain(join(repoDir, "CLAUDE.local.md"));
    expect(manifest.files).toContain(join(repoDir, ".claude", "settings.local.json"));
  });

  it("skips settings.local.json with malformed JSON", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const repoDir = makeRepoDir(tmp.dir);
    mkdirSync(join(repoDir, ".claude"), { recursive: true });
    writeFileSync(join(repoDir, ".claude", "settings.local.json"), "{not valid json}");
    const result = runOverlay({
      agentsHome,
      repoDir,
      stateDir: join(tmp.dir, "state"),
      dryRun: false,
      tools: ["claude"],
    });
    expect(result.skipped).toContain(join(repoDir, ".claude", "settings.local.json"));
    expect(readFileSync(join(repoDir, ".claude", "settings.local.json"), "utf8")).toBe(
      "{not valid json}",
    );
  });
});
