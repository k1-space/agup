import { describe, it, expect } from "bun:test";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
  existsSync,
  mkdirSync,
  symlinkSync,
} from "fs";
import { join, dirname } from "path";
import { tmpdir } from "os";
import { runClean } from "../../src/lib/clean";
import { pathToSlug } from "../../src/lib/slug";
import { addToManifest, readManifest } from "../../src/lib/manifest";

function useTmpDir() {
  const dir = mkdtempSync(join(tmpdir(), "agup-clean-"));
  return {
    dir,
    [Symbol.dispose]() {
      rmSync(dir, { recursive: true });
    },
  };
}

function makeRepoDir(base: string): string {
  const repo = join(base, "repo");
  mkdirSync(join(repo, ".git", "info"), { recursive: true });
  writeFileSync(join(repo, ".git", "info", "exclude"), "");
  return repo;
}

function makeStateDir(base: string): string {
  const state = join(base, "state");
  mkdirSync(state, { recursive: true });
  return state;
}

describe("runClean — repo mode", () => {
  it("removes CLAUDE.local.md with correct sentinel", () => {
    using tmp = useTmpDir();
    const repoDir = makeRepoDir(tmp.dir);
    const stateDir = makeStateDir(tmp.dir);
    const slug = pathToSlug(repoDir);
    const filePath = join(repoDir, "CLAUDE.local.md");
    writeFileSync(filePath, `# agup: ${slug}\n@~/.config/agents/overrides/claude.md\n`);
    addToManifest(join(stateDir, "managed-files.json"), filePath);

    runClean({ stateDir, mode: "repo", repoDir, dryRun: false, force: false });

    expect(existsSync(filePath)).toBe(false);
  });

  it("removes settings.local.json with correct JSON sentinel", () => {
    using tmp = useTmpDir();
    const repoDir = makeRepoDir(tmp.dir);
    const stateDir = makeStateDir(tmp.dir);
    const slug = pathToSlug(repoDir);
    mkdirSync(join(repoDir, ".claude"), { recursive: true });
    const filePath = join(repoDir, ".claude", "settings.local.json");
    writeFileSync(filePath, JSON.stringify({ "//": `agup: ${slug}`, permissions: {} }, null, 2));
    addToManifest(join(stateDir, "managed-files.json"), filePath);

    runClean({ stateDir, mode: "repo", repoDir, dryRun: false, force: false });

    expect(existsSync(filePath)).toBe(false);
  });

  it("skips file without sentinel", () => {
    using tmp = useTmpDir();
    const repoDir = makeRepoDir(tmp.dir);
    const stateDir = makeStateDir(tmp.dir);
    const filePath = join(repoDir, "CLAUDE.local.md");
    writeFileSync(filePath, "# hand-written\n");
    addToManifest(join(stateDir, "managed-files.json"), filePath);

    const result = runClean({ stateDir, mode: "repo", repoDir, dryRun: false, force: false });

    expect(result.skipped).toContain(filePath);
    expect(existsSync(filePath)).toBe(true);
  });

  it("force deletes file without sentinel", () => {
    using tmp = useTmpDir();
    const repoDir = makeRepoDir(tmp.dir);
    const stateDir = makeStateDir(tmp.dir);
    const filePath = join(repoDir, "CLAUDE.local.md");
    writeFileSync(filePath, "# hand-written\n");
    addToManifest(join(stateDir, "managed-files.json"), filePath);

    runClean({ stateDir, mode: "repo", repoDir, dryRun: false, force: true });

    expect(existsSync(filePath)).toBe(false);
  });

  it("strips agup block from .git/info/exclude", () => {
    using tmp = useTmpDir();
    const repoDir = makeRepoDir(tmp.dir);
    const stateDir = makeStateDir(tmp.dir);
    const slug = pathToSlug(repoDir);
    const excludePath = join(repoDir, ".git", "info", "exclude");
    writeFileSync(
      excludePath,
      `# existing\n# agup begin ${slug}\nCLAUDE.local.md\n# agup end ${slug}\n`,
    );

    runClean({ stateDir, mode: "repo", repoDir, dryRun: false, force: false });

    const content = readFileSync(excludePath, "utf8");
    expect(content).not.toContain(`# agup begin ${slug}`);
    expect(content).toContain("# existing");
  });

  it("updates manifest after removal", () => {
    using tmp = useTmpDir();
    const repoDir = makeRepoDir(tmp.dir);
    const stateDir = makeStateDir(tmp.dir);
    const slug = pathToSlug(repoDir);
    const filePath = join(repoDir, "CLAUDE.local.md");
    writeFileSync(filePath, `# agup: ${slug}\n`);
    const manifestPath = join(stateDir, "managed-files.json");
    addToManifest(manifestPath, filePath);

    runClean({ stateDir, mode: "repo", repoDir, dryRun: false, force: false });

    const manifest = readManifest(manifestPath);
    expect(manifest.files).not.toContain(filePath);
  });

  it("dry-run lists actions without writing", () => {
    using tmp = useTmpDir();
    const repoDir = makeRepoDir(tmp.dir);
    const stateDir = makeStateDir(tmp.dir);
    const slug = pathToSlug(repoDir);
    const filePath = join(repoDir, "CLAUDE.local.md");
    writeFileSync(filePath, `# agup: ${slug}\n`);
    addToManifest(join(stateDir, "managed-files.json"), filePath);

    const result = runClean({ stateDir, mode: "repo", repoDir, dryRun: true, force: false });

    expect(existsSync(filePath)).toBe(true);
    expect(result.actions.some((a) => a.startsWith("DELETE"))).toBe(true);
    expect(result.actions.some((a) => a.startsWith("STRIP_EXCLUDE"))).toBe(true);
  });

  it("--repo targets specific path", () => {
    using tmp = useTmpDir();
    const repoDir = makeRepoDir(tmp.dir);
    const stateDir = makeStateDir(tmp.dir);
    const slug = pathToSlug(repoDir);
    const filePath = join(repoDir, "CLAUDE.local.md");
    writeFileSync(filePath, `# agup: ${slug}\n`);
    addToManifest(join(stateDir, "managed-files.json"), filePath);

    runClean({ stateDir, mode: "repo", repoDir, dryRun: false, force: false });

    expect(existsSync(filePath)).toBe(false);
  });
});

describe("runClean — global mode", () => {
  it("removes file with composed sentinel", () => {
    using tmp = useTmpDir();
    const stateDir = makeStateDir(tmp.dir);
    const filePath = join(tmp.dir, "CLAUDE.md");
    writeFileSync(filePath, "# agup: composed\n@~/.config/agents/AGENTS.md\n");
    addToManifest(join(stateDir, "managed-files.json"), filePath);

    runClean({ stateDir, mode: "global", repoDir: tmp.dir, dryRun: false, force: false });

    expect(existsSync(filePath)).toBe(false);
  });

  it("removes symlinks unconditionally", () => {
    using tmp = useTmpDir();
    const stateDir = makeStateDir(tmp.dir);
    const target = join(tmp.dir, "rule.md");
    const linkPath = join(tmp.dir, "link.md");
    writeFileSync(target, "# rule");
    symlinkSync(target, linkPath);
    addToManifest(join(stateDir, "managed-files.json"), linkPath);

    runClean({ stateDir, mode: "global", repoDir: tmp.dir, dryRun: false, force: false });

    expect(existsSync(linkPath)).toBe(false);
    expect(existsSync(target)).toBe(true);
  });

  it("skips global file without sentinel", () => {
    using tmp = useTmpDir();
    const stateDir = makeStateDir(tmp.dir);
    const filePath = join(tmp.dir, "CLAUDE.md");
    writeFileSync(filePath, "# hand-written\n");
    addToManifest(join(stateDir, "managed-files.json"), filePath);

    const result = runClean({
      stateDir,
      mode: "global",
      repoDir: tmp.dir,
      dryRun: false,
      force: false,
    });

    expect(result.skipped).toContain(filePath);
    expect(existsSync(filePath)).toBe(true);
  });

  it("restores backup after removing global file", () => {
    using tmp = useTmpDir();
    const stateDir = makeStateDir(tmp.dir);
    const filePath = join(tmp.dir, "CLAUDE.md");
    writeFileSync(filePath, "# agup: composed\n");
    addToManifest(join(stateDir, "managed-files.json"), filePath);
    const backupPath = join(stateDir, "backups", "1000", filePath);
    mkdirSync(dirname(backupPath), { recursive: true });
    writeFileSync(backupPath, "# original content\n");

    const result = runClean({
      stateDir,
      mode: "global",
      repoDir: tmp.dir,
      dryRun: false,
      force: false,
    });

    expect(result.removed).toContain(filePath);
    expect(result.restored).toContain(filePath);
    expect(readFileSync(filePath, "utf8")).toBe("# original content\n");
  });

  it("dry-run lists DELETE actions without writing", () => {
    using tmp = useTmpDir();
    const stateDir = makeStateDir(tmp.dir);
    const filePath = join(tmp.dir, "CLAUDE.md");
    writeFileSync(filePath, "# agup: composed\n");
    addToManifest(join(stateDir, "managed-files.json"), filePath);

    const result = runClean({
      stateDir,
      mode: "global",
      repoDir: tmp.dir,
      dryRun: true,
      force: false,
    });

    expect(existsSync(filePath)).toBe(true);
    expect(result.actions.some((a) => a.startsWith("DELETE"))).toBe(true);
  });
});
