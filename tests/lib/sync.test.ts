import { describe, it, expect } from "bun:test";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
  existsSync,
  mkdirSync,
  lstatSync,
  symlinkSync,
  readlinkSync,
} from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { runSync } from "../../src/lib/sync";

function useFixture(
  opts: {
    withAgentInstructions?: boolean;
    withBaseInstructions?: boolean;
  } = {},
) {
  const base = mkdtempSync(join(tmpdir(), "agup-sync-"));
  const agentsHome = join(base, "agents");
  const cacheDir = join(base, "cache");
  const homeDir = join(base, "home");
  const stateDir = join(base, "state");

  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  mkdirSync(join(agentsHome, "claude", "rules"), { recursive: true });

  if (opts.withBaseInstructions !== false) {
    writeFileSync(join(agentsHome, "base", "instructions.md"), "# base");
  }
  if (opts.withAgentInstructions !== false) {
    writeFileSync(join(agentsHome, "claude", "instructions.md"), "# claude");
  }

  return {
    agentsHome,
    cacheDir,
    homeDir,
    stateDir,
    [Symbol.dispose]() {
      rmSync(base, { recursive: true });
    },
  };
}

type ConfigOverrides = Partial<{
  dryRun: boolean;
  force: boolean;
  agents: string[];
  now: string;
}>;

function makeConfig(
  fix: ReturnType<typeof useFixture>,
  overrides: ConfigOverrides = {},
) {
  return {
    agentsHome: fix.agentsHome,
    cacheDir: fix.cacheDir,
    homeDir: fix.homeDir,
    stateDir: fix.stateDir,
    dryRun: false,
    force: false,
    agents: new Array<string>(),
    now: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("runSync — compose+cache+symlink", () => {
  it("first run: cache file written, symlink created, result shows 1 changed", () => {
    using fix = useFixture();
    const result = runSync(makeConfig(fix));
    const cacheFile = join(fix.cacheDir, "claude", "CLAUDE.md");
    const symlink = join(fix.homeDir, ".claude", "CLAUDE.md");
    expect(existsSync(cacheFile)).toBe(true);
    expect(lstatSync(symlink).isSymbolicLink()).toBe(true);
    expect(result.changed.length).toBeGreaterThanOrEqual(1);
  });

  it("second run with same source: 0 changed, symlink unchanged", () => {
    using fix = useFixture();
    runSync(makeConfig(fix));
    const symlink = join(fix.homeDir, ".claude", "CLAUDE.md");
    const linkBefore = lstatSync(symlink);
    const r2 = runSync(makeConfig(fix));
    expect(r2.changed).toHaveLength(0);
    expect(lstatSync(symlink).ino).toBe(linkBefore.ino);
  });

  it("edit source then re-run: composed file updated for changed adapter", () => {
    using fix = useFixture();
    runSync(makeConfig(fix, { agents: ["claude"] }));
    writeFileSync(
      join(fix.agentsHome, "base", "instructions.md"),
      "# base updated",
    );
    const r2 = runSync(makeConfig(fix, { agents: ["claude"] }));
    expect(r2.changed).toHaveLength(1);
    const cacheFile = join(fix.cacheDir, "claude", "CLAUDE.md");
    expect(readFileSync(cacheFile, "utf8")).toContain("# base updated");
  });

  it("missing agent instructions: runs without error, base-only output", () => {
    using fix = useFixture({ withAgentInstructions: false });
    expect(() => runSync(makeConfig(fix))).not.toThrow();
    const cacheFile = join(fix.cacheDir, "claude", "CLAUDE.md");
    const content = readFileSync(cacheFile, "utf8");
    expect(content).toContain("# base");
    expect(content).not.toContain("# claude");
  });

  it("missing base instructions: runs without error, empty base", () => {
    using fix = useFixture({ withBaseInstructions: false });
    expect(() => runSync(makeConfig(fix))).not.toThrow();
    const cacheFile = join(fix.cacheDir, "claude", "CLAUDE.md");
    expect(existsSync(cacheFile)).toBe(true);
  });

  it("rule files in base/rules/ appear as @/absolute/path in composed file", () => {
    using fix = useFixture();
    const rulePath = join(fix.agentsHome, "base", "rules", "style.md");
    writeFileSync(rulePath, "# style");
    runSync(makeConfig(fix));
    const cacheFile = join(fix.cacheDir, "claude", "CLAUDE.md");
    const content = readFileSync(cacheFile, "utf8");
    expect(content).toContain(`@${rulePath}`);
  });

  it("--dry-run: no files written, would-write ops recorded, 0 changed", () => {
    using fix = useFixture();
    const result = runSync(makeConfig(fix, { dryRun: true }));
    const cacheFile = join(fix.cacheDir, "claude", "CLAUDE.md");
    expect(existsSync(cacheFile)).toBe(false);
    expect(result.ops.some((o) => o.kind === "change" && o.dryRun)).toBe(true);
    expect(result.changed).toHaveLength(0);
  });

  it("--force: replaces symlink pointing elsewhere", () => {
    using fix = useFixture();
    const symlinkPath = join(fix.homeDir, ".claude", "CLAUDE.md");
    mkdirSync(join(fix.homeDir, ".claude"), { recursive: true });
    const elsewhere = join(fix.homeDir, "other.md");
    writeFileSync(elsewhere, "other");
    // create symlink pointing elsewhere
    symlinkSync(elsewhere, symlinkPath);
    runSync(makeConfig(fix, { force: true }));
    const cacheFile = join(fix.cacheDir, "claude", "CLAUDE.md");
    expect(lstatSync(symlinkPath).isSymbolicLink()).toBe(true);
    // symlink now points to cache file
    expect(readlinkSync(symlinkPath)).toBe(cacheFile);
  });

  it("no --force: foreign symlink skipped, original target preserved", () => {
    using fix = useFixture();
    const symlinkPath = join(fix.homeDir, ".claude", "CLAUDE.md");
    mkdirSync(join(fix.homeDir, ".claude"), { recursive: true });
    const elsewhere = join(fix.homeDir, "other.md");
    writeFileSync(elsewhere, "other");
    symlinkSync(elsewhere, symlinkPath);
    const result = runSync(makeConfig(fix, { force: false }));
    expect(result.skipped).toContain(symlinkPath);
    expect(readlinkSync(symlinkPath)).toBe(elsewhere);
  });

  it("no --force: foreign symlink skip warns so it survives quiet output", () => {
    using fix = useFixture();
    const symlinkPath = join(fix.homeDir, ".claude", "CLAUDE.md");
    mkdirSync(join(fix.homeDir, ".claude"), { recursive: true });
    const elsewhere = join(fix.homeDir, "other.md");
    writeFileSync(elsewhere, "other");
    symlinkSync(elsewhere, symlinkPath);
    const result = runSync(makeConfig(fix, { force: false }));
    expect(result.warnings.some((w) => w.includes(symlinkPath))).toBe(true);
  });

  it("claude owned settings: target equals source after first sync", () => {
    using fix = useFixture();
    const source = {
      permissions: { allow: ["Bash(ls:*)"] },
      skipAutoPermissionPrompt: true,
    };
    writeFileSync(
      join(fix.agentsHome, "claude", "settings.json"),
      JSON.stringify(source),
    );
    runSync(makeConfig(fix));
    const settings = JSON.parse(
      readFileSync(join(fix.homeDir, ".claude", "settings.json"), "utf8"),
    );
    expect(settings).toEqual(source);
  });

  it("claude owned settings: key removed from source is removed from live target", () => {
    using fix = useFixture();
    const claudeSettings = join(fix.agentsHome, "claude", "settings.json");
    writeFileSync(
      claudeSettings,
      JSON.stringify({
        permissions: { allow: ["Bash(ls:*)"] },
        skipAutoPermissionPrompt: true,
      }),
    );
    runSync(makeConfig(fix));
    writeFileSync(
      claudeSettings,
      JSON.stringify({ permissions: { allow: ["Bash(ls:*)"] } }),
    );
    runSync(makeConfig(fix));
    const settings = JSON.parse(
      readFileSync(join(fix.homeDir, ".claude", "settings.json"), "utf8"),
    );
    expect(settings).toEqual({ permissions: { allow: ["Bash(ls:*)"] } });
  });

  it("claude owned settings: rule moved between lists lands in exactly one list", () => {
    using fix = useFixture();
    const claudeSettings = join(fix.agentsHome, "claude", "settings.json");
    writeFileSync(
      claudeSettings,
      JSON.stringify({ permissions: { deny: ["Edit(**/CLAUDE.md)"] } }),
    );
    runSync(makeConfig(fix));
    writeFileSync(
      claudeSettings,
      JSON.stringify({ permissions: { ask: ["Edit(**/CLAUDE.md)"] } }),
    );
    runSync(makeConfig(fix));
    const settings = JSON.parse(
      readFileSync(join(fix.homeDir, ".claude", "settings.json"), "utf8"),
    );
    expect(settings.permissions.ask).toEqual(["Edit(**/CLAUDE.md)"]);
    expect(settings.permissions.deny).toBeUndefined();
  });

  it("claude owned settings: foreign target skipped with warning, not clobbered", () => {
    using fix = useFixture();
    writeFileSync(
      join(fix.agentsHome, "claude", "settings.json"),
      JSON.stringify({ managed: "canonical" }),
    );
    const target = join(fix.homeDir, ".claude", "settings.json");
    mkdirSync(join(fix.homeDir, ".claude"), { recursive: true });
    writeFileSync(target, JSON.stringify({ handWritten: true }));
    const result = runSync(makeConfig(fix, { force: false }));
    expect(result.skipped).toContain(target);
    expect(result.warnings.some((w) => w.includes(target))).toBe(true);
    expect(JSON.parse(readFileSync(target, "utf8"))).toEqual({
      handWritten: true,
    });
  });

  it("claude owned settings: --force overwrites a foreign target", () => {
    using fix = useFixture();
    writeFileSync(
      join(fix.agentsHome, "claude", "settings.json"),
      JSON.stringify({ managed: "canonical" }),
    );
    const target = join(fix.homeDir, ".claude", "settings.json");
    mkdirSync(join(fix.homeDir, ".claude"), { recursive: true });
    writeFileSync(target, JSON.stringify({ handWritten: true }));
    runSync(makeConfig(fix, { force: true }));
    expect(JSON.parse(readFileSync(target, "utf8"))).toEqual({
      managed: "canonical",
    });
  });

  it("no settings file touched when source absent", () => {
    using fix = useFixture();
    const settingsPath = join(fix.homeDir, ".claude", "settings.json");
    runSync(makeConfig(fix));
    expect(existsSync(settingsPath)).toBe(false);
  });

  it("composed file first line is HTML comment sentinel", () => {
    using fix = useFixture();
    runSync(makeConfig(fix));
    const cacheFile = join(fix.cacheDir, "claude", "CLAUDE.md");
    const content = readFileSync(cacheFile, "utf8");
    expect(content.split("\n")[0]).toBe("<!-- agup:composed -->");
  });

  it("no tilde in any path written to composed file", () => {
    using fix = useFixture();
    const rulePath = join(fix.agentsHome, "base", "rules", "style.md");
    writeFileSync(rulePath, "# style");
    runSync(makeConfig(fix));
    const cacheFile = join(fix.cacheDir, "claude", "CLAUDE.md");
    const content = readFileSync(cacheFile, "utf8");
    expect(content).not.toContain("~");
  });

  it("rule with agents: [claude] included for claude adapter", () => {
    using fix = useFixture();
    const rulePath = join(fix.agentsHome, "base", "rules", "style.md");
    writeFileSync(
      rulePath,
      "---\nname: style\ndescription: Style\nagents: [claude]\n---\n# style content",
    );
    runSync(makeConfig(fix));
    const content = readFileSync(
      join(fix.cacheDir, "claude", "CLAUDE.md"),
      "utf8",
    );
    expect(content).toContain(`@${rulePath}`);
  });

  it("rule with deprecated providers: [claude] alias included for claude adapter", () => {
    using fix = useFixture();
    const rulePath = join(fix.agentsHome, "base", "rules", "style.md");
    writeFileSync(
      rulePath,
      "---\nname: style\ndescription: Style\nproviders: [claude]\n---\n# style content",
    );
    runSync(makeConfig(fix));
    const content = readFileSync(
      join(fix.cacheDir, "claude", "CLAUDE.md"),
      "utf8",
    );
    expect(content).toContain(`@${rulePath}`);
  });

  it("rule with agents: [codex] excluded for claude adapter", () => {
    using fix = useFixture();
    const rulePath = join(fix.agentsHome, "base", "rules", "style.md");
    writeFileSync(
      rulePath,
      "---\nname: style\ndescription: Style\nagents: [codex]\n---\n# style content",
    );
    runSync(makeConfig(fix));
    const content = readFileSync(
      join(fix.cacheDir, "claude", "CLAUDE.md"),
      "utf8",
    );
    expect(content).not.toContain(`@${rulePath}`);
  });

  it("rule with agents: [claude] excluded for codex adapter", () => {
    using fix = useFixture();
    mkdirSync(join(fix.agentsHome, "codex", "rules"), { recursive: true });
    writeFileSync(join(fix.agentsHome, "codex", "instructions.md"), "# codex");
    const rulePath = join(fix.agentsHome, "base", "rules", "style.md");
    writeFileSync(
      rulePath,
      "---\nname: style\ndescription: Style\nagents: [claude]\n---\n# style content",
    );
    runSync(makeConfig(fix, { agents: ["codex"] }));
    const content = readFileSync(
      join(fix.cacheDir, "codex", "AGENTS.md"),
      "utf8",
    );
    expect(content).not.toContain("style content");
  });

  it("rule with no agents included for all adapters", () => {
    using fix = useFixture();
    const rulePath = join(fix.agentsHome, "base", "rules", "style.md");
    writeFileSync(
      rulePath,
      "---\nname: style\ndescription: Style\n---\n# style content",
    );
    runSync(makeConfig(fix));
    const content = readFileSync(
      join(fix.cacheDir, "claude", "CLAUDE.md"),
      "utf8",
    );
    expect(content).toContain(`@${rulePath}`);
  });

  it("codex adapter: no-agents rule inlined with block-fence annotations", () => {
    using fix = useFixture();
    mkdirSync(join(fix.agentsHome, "codex", "rules"), { recursive: true });
    writeFileSync(join(fix.agentsHome, "codex", "instructions.md"), "# codex");
    writeFileSync(
      join(fix.agentsHome, "base", "rules", "style.md"),
      "---\nname: style\ndescription: Style\n---\n# style content",
    );
    runSync(makeConfig(fix, { agents: ["codex"] }));
    const content = readFileSync(
      join(fix.cacheDir, "codex", "AGENTS.md"),
      "utf8",
    );
    expect(content).toContain("<!-- agup:block-begin style -->");
    expect(content).toContain("<!-- agup:block-end style -->");
    expect(content).toContain("# style content");
  });

  it("gemini owned settings: key removed from source is removed from live target", () => {
    using fix = useFixture();
    mkdirSync(join(fix.agentsHome, "gemini", "rules"), { recursive: true });
    writeFileSync(
      join(fix.agentsHome, "gemini", "instructions.md"),
      "# gemini",
    );
    const geminiSettings = join(fix.agentsHome, "gemini", "settings.json");
    writeFileSync(
      geminiSettings,
      JSON.stringify({ managed: "canonical", stale: "gone" }),
    );
    runSync(makeConfig(fix, { agents: ["gemini"] }));
    writeFileSync(geminiSettings, JSON.stringify({ managed: "canonical" }));
    runSync(makeConfig(fix, { agents: ["gemini"] }));
    const settings = JSON.parse(
      readFileSync(join(fix.homeDir, ".gemini", "settings.json"), "utf8"),
    );
    expect(settings).toEqual({ managed: "canonical" });
  });

  it("gemini owned settings: target equals source after sync", () => {
    using fix = useFixture();
    mkdirSync(join(fix.agentsHome, "gemini", "rules"), { recursive: true });
    writeFileSync(
      join(fix.agentsHome, "gemini", "instructions.md"),
      "# gemini",
    );
    const source = { permissions: { deny: ["read_file(secret)"] } };
    writeFileSync(
      join(fix.agentsHome, "gemini", "settings.json"),
      JSON.stringify(source),
    );
    runSync(makeConfig(fix, { agents: ["gemini"] }));
    const settings = JSON.parse(
      readFileSync(join(fix.homeDir, ".gemini", "settings.json"), "utf8"),
    );
    expect(settings).toEqual(source);
  });

  it("gemini owned settings: rule moved between lists lands in exactly one list", () => {
    using fix = useFixture();
    mkdirSync(join(fix.agentsHome, "gemini", "rules"), { recursive: true });
    writeFileSync(
      join(fix.agentsHome, "gemini", "instructions.md"),
      "# gemini",
    );
    const geminiSettings = join(fix.agentsHome, "gemini", "settings.json");
    writeFileSync(
      geminiSettings,
      JSON.stringify({ permissions: { deny: ["read_file(secret)"] } }),
    );
    runSync(makeConfig(fix, { agents: ["gemini"] }));
    writeFileSync(
      geminiSettings,
      JSON.stringify({ permissions: { ask: ["read_file(secret)"] } }),
    );
    runSync(makeConfig(fix, { agents: ["gemini"] }));
    const settings = JSON.parse(
      readFileSync(join(fix.homeDir, ".gemini", "settings.json"), "utf8"),
    );
    expect(settings.permissions.ask).toEqual(["read_file(secret)"]);
    expect(settings.permissions.deny).toBeUndefined();
  });

  it("gemini settings written with 2-space indent and trailing newline", () => {
    using fix = useFixture();
    mkdirSync(join(fix.agentsHome, "gemini", "rules"), { recursive: true });
    writeFileSync(
      join(fix.agentsHome, "gemini", "instructions.md"),
      "# gemini",
    );
    writeFileSync(
      join(fix.agentsHome, "gemini", "settings.json"),
      JSON.stringify({ managed: "canonical" }),
    );
    runSync(makeConfig(fix, { agents: ["gemini"] }));
    const raw = readFileSync(
      join(fix.homeDir, ".gemini", "settings.json"),
      "utf8",
    );
    expect(raw).toBe('{\n  "managed": "canonical"\n}\n');
  });

  it("second gemini settings sync on unchanged canonical source leaves the target unchanged", () => {
    using fix = useFixture();
    mkdirSync(join(fix.agentsHome, "gemini", "rules"), { recursive: true });
    writeFileSync(
      join(fix.agentsHome, "gemini", "instructions.md"),
      "# gemini",
    );
    writeFileSync(
      join(fix.agentsHome, "gemini", "settings.json"),
      JSON.stringify({ managed: "canonical" }),
    );
    const target = join(fix.homeDir, ".gemini", "settings.json");
    const first = runSync(makeConfig(fix, { agents: ["gemini"] }));
    const second = runSync(makeConfig(fix, { agents: ["gemini"] }));
    expect(first.changed).toContain(target);
    expect(second.changed).not.toContain(target);
  });

  it("codex config.toml surgically merged: unmanaged key kept, stale managed key overwritten", () => {
    using fix = useFixture();
    mkdirSync(join(fix.agentsHome, "codex", "rules"), { recursive: true });
    writeFileSync(join(fix.agentsHome, "codex", "instructions.md"), "# codex");
    writeFileSync(
      join(fix.agentsHome, "codex", "config.toml"),
      `model = "gpt-5.5"\n`,
    );
    mkdirSync(join(fix.homeDir, ".codex"), { recursive: true });
    writeFileSync(
      join(fix.homeDir, ".codex", "config.toml"),
      `# hand-edited\nmodel = "old"\nunmanaged = "keep"\n`,
    );
    runSync(
      makeConfig(fix, { agents: ["codex"], now: "2026-08-18T14:32:00.000Z" }),
    );
    const raw = readFileSync(
      join(fix.homeDir, ".codex", "config.toml"),
      "utf8",
    );
    expect(raw).toBe(
      `# hand-edited\n# agup:managed 2026-08-18T14:32:00.000Z\nmodel = "gpt-5.5"\nunmanaged = "keep"\n`,
    );
  });

  it("second codex config.toml sync on unchanged source leaves the target unchanged", () => {
    using fix = useFixture();
    mkdirSync(join(fix.agentsHome, "codex", "rules"), { recursive: true });
    writeFileSync(join(fix.agentsHome, "codex", "instructions.md"), "# codex");
    writeFileSync(
      join(fix.agentsHome, "codex", "config.toml"),
      `model = "gpt-5.5"\n`,
    );
    const target = join(fix.homeDir, ".codex", "config.toml");
    const first = runSync(makeConfig(fix, { agents: ["codex"] }));
    const second = runSync(makeConfig(fix, { agents: ["codex"] }));
    expect(first.changed).toContain(target);
    expect(second.changed).not.toContain(target);
  });

  it("codex config: a managed scalar dropped from source is removed on the next sync, leaving unmanaged content byte-identical", () => {
    using fix = useFixture();
    mkdirSync(join(fix.agentsHome, "codex", "rules"), { recursive: true });
    writeFileSync(join(fix.agentsHome, "codex", "instructions.md"), "# codex");
    const codexSource = join(fix.agentsHome, "codex", "config.toml");
    writeFileSync(codexSource, `model = "gpt-5.5"\n`);
    const target = join(fix.homeDir, ".codex", "config.toml");
    mkdirSync(join(fix.homeDir, ".codex"), { recursive: true });
    const userContent = `# user comment\nunmanaged = "keep"\n\n[[mcp_servers.local]]\ncommand = "run"\n`;
    writeFileSync(target, userContent);
    runSync(makeConfig(fix, { agents: ["codex"] }));
    writeFileSync(codexSource, ``);
    runSync(makeConfig(fix, { agents: ["codex"] }));
    expect(readFileSync(target, "utf8")).toBe(userContent);
  });

  it("codex config: editing a canonical hook block leaves exactly one block for that event, not a duplicate", () => {
    using fix = useFixture();
    mkdirSync(join(fix.agentsHome, "codex", "rules"), { recursive: true });
    writeFileSync(join(fix.agentsHome, "codex", "instructions.md"), "# codex");
    const codexSource = join(fix.agentsHome, "codex", "config.toml");
    writeFileSync(
      codexSource,
      `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "old"\n`,
    );
    runSync(makeConfig(fix, { agents: ["codex"] }));
    writeFileSync(
      codexSource,
      `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "new"\n`,
    );
    runSync(makeConfig(fix, { agents: ["codex"] }));
    const raw = readFileSync(
      join(fix.homeDir, ".codex", "config.toml"),
      "utf8",
    );
    expect(raw.match(/\[\[hooks\.PreToolUse\]\]/g)?.length).toBe(1);
    expect(raw).not.toContain('command = "old"');
  });

  it("codex config: --dry-run writes neither the target nor the footprint store", () => {
    using fix = useFixture();
    mkdirSync(join(fix.agentsHome, "codex", "rules"), { recursive: true });
    writeFileSync(join(fix.agentsHome, "codex", "instructions.md"), "# codex");
    writeFileSync(
      join(fix.agentsHome, "codex", "config.toml"),
      `model = "gpt-5.5"\n`,
    );
    runSync(makeConfig(fix, { agents: ["codex"], dryRun: true }));
    expect(existsSync(join(fix.homeDir, ".codex", "config.toml"))).toBe(false);
    expect(existsSync(join(fix.stateDir, "settings-footprints.json"))).toBe(
      false,
    );
  });

  it("gemini adapter: no-agents rule inlined with block-fence annotations", () => {
    using fix = useFixture();
    mkdirSync(join(fix.agentsHome, "gemini", "rules"), { recursive: true });
    writeFileSync(
      join(fix.agentsHome, "gemini", "instructions.md"),
      "# gemini",
    );
    writeFileSync(
      join(fix.agentsHome, "base", "rules", "style.md"),
      "---\nname: style\ndescription: Style\n---\n# style content",
    );
    runSync(makeConfig(fix, { agents: ["gemini"] }));
    const content = readFileSync(
      join(fix.cacheDir, "gemini", "GEMINI.md"),
      "utf8",
    );
    expect(content).toContain("<!-- agup:block-begin style -->");
    expect(content).toContain("<!-- agup:block-end style -->");
    expect(content).toContain("# style content");
  });
});
