import { describe, it, expect } from "bun:test";
import {
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
  readFileSync,
  existsSync,
  mkdirSync,
  lstatSync,
} from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { runSync } from "../../src/lib/sync";

const SENTINEL = "# agup: global";

function useFixture() {
  const base = mkdtempSync(join(tmpdir(), "agup-sync-"));
  const agentsHome = join(base, "agents");
  mkdirSync(join(agentsHome, "rules"), { recursive: true });
  mkdirSync(join(agentsHome, "overrides"), { recursive: true });
  mkdirSync(join(agentsHome, "settings"), { recursive: true });
  writeFileSync(join(agentsHome, "AGENTS.md"), "# agents");
  writeFileSync(join(agentsHome, "STANDARDS.md"), "# standards");
  writeFileSync(join(agentsHome, "overrides", "claude.md"), "# claude override");
  writeFileSync(join(agentsHome, "rules", "testing.rules.md"), "# testing rules");
  writeFileSync(
    join(agentsHome, "settings", "claude.json"),
    JSON.stringify({ permissions: { allow: ["Bash(ls:*)"] } }),
  );
  const claudeDir = join(base, "claude");
  const stateDir = join(base, "state");
  mkdirSync(claudeDir, { recursive: true });
  mkdirSync(stateDir, { recursive: true });
  return {
    agentsHome,
    claudeDir,
    stateDir,
    [Symbol.dispose]() {
      rmSync(base, { recursive: true });
    },
  };
}

describe("runSync — Claude", () => {
  it("writes CLAUDE.md with sentinel + @imports", () => {
    using fix = useFixture();
    runSync({
      agentsHome: fix.agentsHome,
      claudeDir: fix.claudeDir,
      stateDir: fix.stateDir,
      dryRun: false,
      force: false,
      tools: ["claude"],
    });
    const content = readFileSync(join(fix.claudeDir, "CLAUDE.md"), "utf8");
    expect(content.startsWith(SENTINEL)).toBe(true);
    expect(content).toContain("@~/.config/agents/AGENTS.md");
    expect(content).toContain("@~/.config/agents/overrides/claude.md");
  });

  it("symlinks rules from agentsHome", () => {
    using fix = useFixture();
    runSync({
      agentsHome: fix.agentsHome,
      claudeDir: fix.claudeDir,
      stateDir: fix.stateDir,
      dryRun: false,
      force: false,
      tools: ["claude"],
    });
    expect(lstatSync(join(fix.claudeDir, "rules", "testing.rules.md")).isSymbolicLink()).toBe(true);
  });

  it("writes merged settings.json", () => {
    using fix = useFixture();
    writeFileSync(
      join(fix.claudeDir, "settings.json"),
      JSON.stringify({ permissions: { allow: ["Bash(git:*)"] } }),
    );
    runSync({
      agentsHome: fix.agentsHome,
      claudeDir: fix.claudeDir,
      stateDir: fix.stateDir,
      dryRun: false,
      force: false,
      tools: ["claude"],
    });
    const settings = JSON.parse(readFileSync(join(fix.claudeDir, "settings.json"), "utf8"));
    expect(settings.permissions.allow).toContain("Bash(ls:*)");
    expect(settings.permissions.allow).toContain("Bash(git:*)");
  });

  it("dry-run writes nothing", () => {
    using fix = useFixture();
    runSync({
      agentsHome: fix.agentsHome,
      claudeDir: fix.claudeDir,
      stateDir: fix.stateDir,
      dryRun: true,
      force: false,
      tools: ["claude"],
    });
    expect(existsSync(join(fix.claudeDir, "CLAUDE.md"))).toBe(false);
  });

  it("skips existing file without sentinel unless --force", () => {
    using fix = useFixture();
    writeFileSync(join(fix.claudeDir, "CLAUDE.md"), "# hand-written");
    const result = runSync({
      agentsHome: fix.agentsHome,
      claudeDir: fix.claudeDir,
      stateDir: fix.stateDir,
      dryRun: false,
      force: false,
      tools: ["claude"],
    });
    expect(result.skipped).toContain(join(fix.claudeDir, "CLAUDE.md"));
    expect(readFileSync(join(fix.claudeDir, "CLAUDE.md"), "utf8")).toBe("# hand-written");
  });

  it("overwrites with --force even without sentinel", () => {
    using fix = useFixture();
    writeFileSync(join(fix.claudeDir, "CLAUDE.md"), "# hand-written");
    runSync({
      agentsHome: fix.agentsHome,
      claudeDir: fix.claudeDir,
      stateDir: fix.stateDir,
      dryRun: false,
      force: true,
      tools: ["claude"],
    });
    expect(readFileSync(join(fix.claudeDir, "CLAUDE.md"), "utf8").startsWith(SENTINEL)).toBe(true);
  });

  it("second run is a no-op (0 changed)", () => {
    using fix = useFixture();
    runSync({
      agentsHome: fix.agentsHome,
      claudeDir: fix.claudeDir,
      stateDir: fix.stateDir,
      dryRun: false,
      force: false,
      tools: ["claude"],
    });
    const r2 = runSync({
      agentsHome: fix.agentsHome,
      claudeDir: fix.claudeDir,
      stateDir: fix.stateDir,
      dryRun: false,
      force: false,
      tools: ["claude"],
    });
    expect(r2.changed).toHaveLength(0);
  });

  it("records CLAUDE.md, rules symlink, and settings.json in manifest", () => {
    using fix = useFixture();
    runSync({
      agentsHome: fix.agentsHome,
      claudeDir: fix.claudeDir,
      stateDir: fix.stateDir,
      dryRun: false,
      force: false,
      tools: ["claude"],
    });
    const manifest = JSON.parse(readFileSync(join(fix.stateDir, "managed-files.json"), "utf8"));
    expect(manifest.files).toHaveLength(3);
    expect(manifest.files).toContain(join(fix.claudeDir, "CLAUDE.md"));
    expect(manifest.files).toContain(join(fix.claudeDir, "rules", "testing.rules.md"));
    expect(manifest.files).toContain(join(fix.claudeDir, "settings.json"));
  });

  it("creates a backup of CLAUDE.md before overwriting with its original content", () => {
    using fix = useFixture();
    const original = "# agup: global\n@old";
    writeFileSync(join(fix.claudeDir, "CLAUDE.md"), original);
    runSync({
      agentsHome: fix.agentsHome,
      claudeDir: fix.claudeDir,
      stateDir: fix.stateDir,
      dryRun: false,
      force: false,
      tools: ["claude"],
    });
    const backupBase = join(fix.stateDir, "backups");
    const [timestamp] = readdirSync(backupBase);
    const backedUpContent = readFileSync(
      join(backupBase, timestamp ?? "", fix.claudeDir, "CLAUDE.md"),
      "utf8",
    );
    expect(backedUpContent).toBe(original);
  });
});
