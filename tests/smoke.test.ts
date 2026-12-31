import { describe, it, expect, afterAll } from "bun:test";
import { spawnSync } from "child_process";
import {
  chmodSync,
  mkdtempSync,
  rmSync,
  mkdirSync,
  writeFileSync,
  existsSync,
  readFileSync,
  statSync,
} from "fs";
import { join } from "path";
import { tmpdir } from "os";

// bin/agup is a gitignored build artifact that nothing local rebuilds before
// tests (only CI does), so trusting it would silently smoke-test stale code.
// Compile the binary under test from current source so these end-to-end checks
// always reflect the working tree.
const binDir = mkdtempSync(join(tmpdir(), "agup-smoke-bin-"));
const bin = join(binDir, "agup");
const build = spawnSync(process.execPath, [
  "build",
  join(import.meta.dir, "../src/cli.ts"),
  "--compile",
  "--outfile",
  bin,
]);
if (build.status !== 0) {
  throw new Error(
    `smoke: could not build agup binary\n${build.stderr?.toString() ?? ""}`,
  );
}
afterAll(() => rmSync(binDir, { recursive: true, force: true }));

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
  writeFileSync(join(home, "base", "instructions.md"), "# base");
  writeFileSync(join(home, "claude", "instructions.md"), "# claude");
  writeFileSync(
    join(home, "claude", "settings.json"),
    JSON.stringify({ permissions: { allow: ["Bash(ls:*)"] } }),
  );
  return home;
}

describe("agup CLI binary", () => {
  it("--version exits 0 and prints version", () => {
    const result = spawnSync(bin, ["--version"]);
    expect(result.status).toBe(0);
    expect(result.stdout.toString().trim()).toMatch(/^\d+\.\d+\.\d+/);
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

  it("--help does not mention overlay or clean", () => {
    const result = spawnSync(bin, ["--help"]);
    expect(result.stdout.toString()).not.toContain("overlay");
    expect(result.stdout.toString()).not.toContain("clean");
  });

  it("sync --help exits 0 and lists flags", () => {
    const result = spawnSync(bin, ["sync", "--help"]);
    expect(result.status).toBe(0);
    const out = result.stdout.toString();
    expect(out).toContain("--dry-run");
    expect(out).toContain("--force");
  });

  it("overlay command exits nonzero with unknown command error", () => {
    const result = spawnSync(bin, ["overlay"]);
    expect(result.status).not.toBe(0);
  });

  it("clean command exits nonzero with unknown command error", () => {
    const result = spawnSync(bin, ["clean"]);
    expect(result.status).not.toBe(0);
  });
});

function runSyncBinary(agentsHome: string, outDir: string) {
  return spawnSync(bin, ["sync", "--home", agentsHome, "--out", outDir]);
}

describe("smoke — sync", () => {
  it("sync delivers executable base hooks to every agent", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const hookSource = join(agentsHome, "base", "hooks", "rtk.sh");
    const outDir = join(tmp.dir, "out");
    mkdirSync(join(agentsHome, "base", "hooks"), { recursive: true });
    writeFileSync(hookSource, "#!/bin/sh\necho rtk\n");
    chmodSync(hookSource, 0o755);

    const result = runSyncBinary(agentsHome, outDir);

    expect(result.status).toBe(0);
    for (const agent of ["claude", "codex", "gemini"]) {
      const target = join(outDir, `.${agent}`, "hooks", "rtk.sh");
      expect(readFileSync(target, "utf8")).toBe("#!/bin/sh\necho rtk\n");
      expect(statSync(target).mode & 0o777).toBe(0o755);
    }
    const antigravityHook = join(
      outDir,
      ".gemini",
      "antigravity-cli",
      "hooks",
      "rtk.sh",
    );
    expect(readFileSync(antigravityHook, "utf8")).toBe("#!/bin/sh\necho rtk\n");
    expect(statSync(antigravityHook).mode & 0o777).toBe(0o755);
  });

  it("sync writes composed AGENTS.md for antigravity in cache and symlinks it", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const outDir = join(tmp.dir, "out");

    runSyncBinary(agentsHome, outDir);

    const cacheFile = join(
      outDir,
      ".cache",
      "agup",
      ".out",
      "antigravity",
      "AGENTS.md",
    );
    expect(existsSync(cacheFile)).toBe(true);
    expect(readFileSync(cacheFile, "utf8")).toContain("<!-- agup:composed -->");
    const symlink = join(outDir, ".gemini", "AGENTS.md");
    expect(existsSync(symlink)).toBe(true);
  });

  it("sync writes antigravity subagent in config/agents/<slug>/agent.md", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    mkdirSync(join(agentsHome, "base", "subagents"), { recursive: true });
    writeFileSync(
      join(agentsHome, "base", "subagents", "reviewer.md"),
      `---\nname: reviewer\ndescription: Reviews diff\nmainAgent: true\n---\n# Reviewer\n`,
    );
    const outDir = join(tmp.dir, "out");

    runSyncBinary(agentsHome, outDir);

    const target = join(
      outDir,
      ".gemini",
      "config",
      "agents",
      "reviewer",
      "agent.md",
    );
    expect(existsSync(target)).toBe(true);
    expect(readFileSync(target, "utf8")).toContain("mainAgent: true");
  });

  it("sync writes composed CLAUDE.md in cache and symlinks it", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const outDir = join(tmp.dir, "out");

    runSyncBinary(agentsHome, outDir);

    const cacheFile = join(
      outDir,
      ".cache",
      "agup",
      ".out",
      "claude",
      "CLAUDE.md",
    );
    expect(existsSync(cacheFile)).toBe(true);
    expect(readFileSync(cacheFile, "utf8")).toContain("<!-- agup:composed -->");
  });

  it("sync writes managed-files manifest", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const outDir = join(tmp.dir, "out");

    runSyncBinary(agentsHome, outDir);

    expect(
      existsSync(join(outDir, ".local", "state", "agup", "managed-files.json")),
    ).toBe(true);
  });

  it("sync is idempotent — second run reports zero changes", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const outDir = join(tmp.dir, "out");

    runSyncBinary(agentsHome, outDir);
    const result = runSyncBinary(agentsHome, outDir);

    expect(result.stdout.toString()).toContain("0 changed");
  });

  it("sync removes a settings key deleted from the canonical source", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const outDir = join(tmp.dir, "out");
    const source = join(agentsHome, "claude", "settings.json");
    const target = join(outDir, ".claude", "settings.json");

    writeFileSync(
      source,
      JSON.stringify({
        permissions: { allow: ["Bash(ls:*)"] },
        skipAutoPermissionPrompt: true,
      }),
    );
    runSyncBinary(agentsHome, outDir);
    writeFileSync(
      source,
      JSON.stringify({ permissions: { allow: ["Bash(ls:*)"] } }),
    );
    runSyncBinary(agentsHome, outDir);

    expect(JSON.parse(readFileSync(target, "utf8"))).toEqual({
      permissions: { allow: ["Bash(ls:*)"] },
    });
  });

  it("sync removes a codex config.toml key deleted from the canonical source", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    mkdirSync(join(agentsHome, "codex", "rules"), { recursive: true });
    writeFileSync(join(agentsHome, "codex", "instructions.md"), "# codex");
    const source = join(agentsHome, "codex", "config.toml");
    const outDir = join(tmp.dir, "out");
    const target = join(outDir, ".codex", "config.toml");

    writeFileSync(source, `model = "gpt-5.5"\n`);
    runSyncBinary(agentsHome, outDir);
    writeFileSync(source, ``);
    runSyncBinary(agentsHome, outDir);

    expect(readFileSync(target, "utf8")).not.toContain("model");
  });

  it("sync -v prints the resolved roots block", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const outDir = join(tmp.dir, "out");

    const result = spawnSync(bin, [
      "sync",
      "--home",
      agentsHome,
      "--out",
      outDir,
      "-v",
    ]);

    expect(result.stdout.toString()).toContain("AGENTS_HOME");
  });

  it("sync -vv prints the per-step manifest trace", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const outDir = join(tmp.dir, "out");

    const result = spawnSync(bin, [
      "sync",
      "--home",
      agentsHome,
      "--out",
      outDir,
      "-vv",
    ]);

    expect(result.stdout.toString()).toContain("manifest");
  });

  it("sync -q prints no summary line on stdout", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const outDir = join(tmp.dir, "out");

    const result = spawnSync(bin, [
      "sync",
      "--home",
      agentsHome,
      "--out",
      outDir,
      "-q",
    ]);

    expect(result.stdout.toString()).not.toContain("sync complete");
  });

  it("sync --dry-run announces that no files were written", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const outDir = join(tmp.dir, "out");

    const result = spawnSync(bin, [
      "sync",
      "--home",
      agentsHome,
      "--out",
      outDir,
      "--dry-run",
    ]);

    expect(result.stdout.toString()).toContain("dry-run: no files written");
  });

  it("sync -q -v exits nonzero as a conflicting-flag error", () => {
    const result = spawnSync(bin, ["sync", "-q", "-v"]);
    expect(result.status).toBe(1);
  });
});
