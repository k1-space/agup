import { describe, it, expect } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "fs";
import { dirname, join } from "path";
import { tmpdir } from "os";
import { sync } from "../../src/commands/sync";
import { CODEX_ADAPTER } from "../../src/lib/adapter";
import { parseCodexToml } from "../../src/lib/codex-config";

function makeCodexMachine(sourceToml: string) {
  const base = mkdtempSync(join(tmpdir(), "agup-codex-settings-"));
  const agentsHome = join(base, "agents");
  const homeDir = join(base, "home");
  const stateDir = join(base, "state");
  const cacheDir = join(base, "cache");
  const sourceFile = CODEX_ADAPTER.settingsSource(agentsHome);
  const agentFile = CODEX_ADAPTER.settingsTarget(homeDir);
  if (sourceFile === null || agentFile === null) {
    throw new TypeError("codex has no settings file");
  }
  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  mkdirSync(join(agentsHome, "base", "subagents"), { recursive: true });
  mkdirSync(dirname(sourceFile), { recursive: true });
  mkdirSync(dirname(agentFile), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), "# base");
  writeFileSync(sourceFile, sourceToml);
  process.exitCode = 0;

  return {
    agentFile,
    sourceFile,
    stateDir,
    readAgentText: () => readFileSync(agentFile, "utf8"),
    agentSettings: () =>
      parseCodexToml(readFileSync(agentFile, "utf8"), agentFile),
    writeAgentText: (text: string) => writeFileSync(agentFile, text),
    writeSourceText: (text: string) => writeFileSync(sourceFile, text),
    storedState: () =>
      readdirSync(stateDir)
        .map((name) => readFileSync(join(stateDir, name), "utf8"))
        .join("\n"),
    syncedByOlderAgup(agentText: string, storedLastSync: unknown) {
      mkdirSync(stateDir, { recursive: true });
      writeFileSync(agentFile, agentText);
      writeFileSync(
        join(stateDir, "managed-files.json"),
        JSON.stringify({ files: [agentFile] }),
      );
      writeFileSync(
        join(stateDir, "settings-footprints.json"),
        JSON.stringify({ [agentFile]: storedLastSync }),
      );
    },
    snapshot: () =>
      readdirSync(base, { recursive: true, encoding: "utf8" })
        .map((name) => join(base, name))
        .filter((path) => statSync(path).isFile())
        .sort()
        .map((path) => [
          path,
          readFileSync(path, "utf8"),
          statSync(path).mtimeMs,
        ]),
    sync(...args: string[]) {
      const stdout: string[] = [];
      const stderr: string[] = [];
      const { log, error } = console;
      console.log = (line: string) => void stdout.push(line);
      console.error = (line: string) => void stderr.push(line);
      process.exitCode = 0;
      try {
        sync(["--agent", "codex", ...args], {
          agentsHome,
          homeDir,
          stateDir,
          cacheDir,
        });
      } finally {
        console.log = log;
        console.error = error;
      }
      return { stdout, stderr, exitCode: process.exitCode };
    },
    [Symbol.dispose]() {
      process.exitCode = 0;
      rmSync(base, { recursive: true });
    },
  };
}

const ADDED_MUST_MATCH_CASES: [string, string, RegExp][] = [
  [
    "sandbox_mode",
    'model = "gpt-5.5"\nsandbox_mode = "danger-full-access"\n\n[features]\njs_repl = true\n',
    /: sandbox_mode .*was added .*removed\./,
  ],
  [
    "approval_policy",
    'model = "gpt-5.5"\napproval_policy = { granular = { sandbox_approval = true, rules = true } }\n\n[features]\njs_repl = true\n',
    /: approval_policy.*was added .*removed\./,
  ],
  [
    "sandbox_workspace_write",
    'model = "gpt-5.5"\n\n[features]\njs_repl = true\n\n[sandbox_workspace_write]\nnetwork_access = true\n',
    /: sandbox_workspace_write\.network_access .*was added .*removed\./,
  ],
  [
    "approvals_reviewer",
    'model = "gpt-5.5"\napprovals_reviewer = "none"\n\n[features]\njs_repl = true\n',
    /: approvals_reviewer .*was added .*removed\./,
  ],
  [
    "default_permissions",
    'model = "gpt-5.5"\ndefault_permissions = "open"\n\n[features]\njs_repl = true\n',
    /: default_permissions .*was added .*removed\./,
  ],
  [
    "permissions",
    'model = "gpt-5.5"\n\n[features]\njs_repl = true\n\n[permissions.extra]\nallow = true\n',
    /: permissions\.extra\.allow .*was added .*removed\./,
  ],
  [
    "features.network_proxy (boolean)",
    'model = "gpt-5.5"\n\n[features]\njs_repl = true\nnetwork_proxy = true\n',
    /: features\.network_proxy .*was added .*removed\./,
  ],
  [
    "features.network_proxy (table)",
    'model = "gpt-5.5"\n\n[features]\njs_repl = true\n\n[features.network_proxy]\nenabled = true\n',
    /: features\.network_proxy\.enabled .*was added .*removed\./,
  ],
];

const AGENT_ONLY_CONTENT = `# my notes
model = "gpt-5.5"

[features]
js_repl = true

[projects."/repo"]
trust_level = "trusted"

[plugins.demo]
enabled = true

[hooks.state.demo]
enabled = true

[[skills.config]]
path = "/x"
enabled = false
`;

function makeLegacyUpgradedMachine() {
  const oldHook = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;
  const machine = makeCodexMachine(`model = "gpt-5.5"\n\n${oldHook}`);
  machine.sync();
  const hookBlocks = JSON.parse(
    readFileSync(join(machine.stateDir, "settings-footprints.json"), "utf8"),
  )[machine.agentFile].hookBlocks;
  const existingWithHook = machine.readAgentText();

  machine.writeSourceText('model = "gpt-5.5"\n');
  machine.syncedByOlderAgup(
    'sandbox_mode = "danger-full-access"\nuser_key = "keep"\n' +
      existingWithHook.replace('model = "gpt-5.5"', 'model = "gpt-4o"'),
    {
      scalars: [{ tablePath: "", key: "model", valueText: '"gpt-5.5"' }],
      hookBlocks,
    },
  );
  return machine;
}

describe("agup sync — Codex's settings", () => {
  it("restores a changed source setting", () => {
    using machine = makeCodexMachine('model = "gpt-5.5"\n');
    machine.sync();
    machine.writeAgentText('model = "gpt-4o"\n');

    machine.sync();

    expect(machine.agentSettings()).toEqual({ model: "gpt-5.5" });
  });

  it("warns about a changed source setting with its old and new values", () => {
    using machine = makeCodexMachine('model = "gpt-5.5"\n');
    machine.sync();
    machine.writeAgentText('model = "gpt-4o"\n');

    const { stderr } = machine.sync();

    expect(stderr).toEqual([
      expect.stringMatching(/: model .*Old: "gpt-4o"\. New: "gpt-5\.5"\./),
    ]);
  });

  it("restores a removed source setting", () => {
    using machine = makeCodexMachine('model = "gpt-5.5"\n');
    machine.sync();
    machine.writeAgentText("");

    machine.sync();

    expect(machine.agentSettings()).toEqual({ model: "gpt-5.5" });
  });

  it("warns about a removed source setting with its old and new values", () => {
    using machine = makeCodexMachine('model = "gpt-5.5"\n');
    machine.sync();
    machine.writeAgentText("");

    const { stderr } = machine.sync();

    expect(stderr).toEqual([
      expect.stringMatching(/: model .*Old: not set\. New: "gpt-5\.5"\./),
    ]);
  });

  it("keeps agent-only settings including projects, plugins, hook state, and skills byte-identical", () => {
    using machine = makeCodexMachine('model = "gpt-5.5"\n');
    machine.sync();
    machine.writeAgentText(AGENT_ONLY_CONTENT);

    machine.sync();

    expect(machine.readAgentText()).toBe(AGENT_ONLY_CONTENT);
  });

  it("prints zero agent-only lines for Codex", () => {
    using machine = makeCodexMachine('model = "gpt-5.5"\n');
    machine.sync();
    machine.writeAgentText(AGENT_ONLY_CONTENT);

    const { stdout, stderr } = machine.sync();

    expect([...stdout, ...stderr].join("\n")).not.toContain("agent-only");
  });

  it.each(ADDED_MUST_MATCH_CASES)(
    "removes added %s while leaving sibling features untouched",
    (_label, agentToml) => {
      using machine = makeCodexMachine('model = "gpt-5.5"\n');
      machine.sync();
      machine.writeAgentText(agentToml);

      machine.sync();

      expect(machine.agentSettings()).toEqual({
        model: "gpt-5.5",
        features: { js_repl: true },
      });
    },
  );

  it.each(ADDED_MUST_MATCH_CASES)(
    "warns when removing added %s",
    (_label, agentToml, expectedWarning) => {
      using machine = makeCodexMachine('model = "gpt-5.5"\n');
      machine.sync();
      machine.writeAgentText(agentToml);

      const { stderr } = machine.sync();

      expect(stderr.join("\n")).toMatch(expectedWarning);
    },
  );

  it("preserves comments, blank lines, and key order byte-identical when restoring drift", () => {
    using machine = makeCodexMachine('model = "gpt-5.5"\n');
    machine.sync();
    machine.writeAgentText(`# top note
custom = 1

model = "gpt-4o" # inline note

tail = 2
`);

    machine.sync();

    expect(machine.readAgentText()).toMatch(
      /^# top note\ncustom = 1\n\n# agup:managed .+\nmodel = "gpt-5\.5" # inline note\n\ntail = 2\n$/,
    );
  });

  it.each([[[]], [["-vv"]], [["--dry-run"]]])(
    "never prints secret values for mcp_servers.*.env or shell_environment_policy.set with flags %j",
    (flags) => {
      const source = `[mcp_servers.github.env]
TOKEN = "secret-source-1"

[shell_environment_policy.set]
API_KEY = "secret-source-2"
`;
      using machine = makeCodexMachine(source);
      machine.sync();
      machine.writeAgentText(`[mcp_servers.github.env]
TOKEN = "secret-agent-1"

[shell_environment_policy.set]
API_KEY = "secret-agent-2"
`);

      const { stdout, stderr } = machine.sync(...flags);

      expect([...stdout, ...stderr].join("\n")).not.toContain("secret");
    },
  );

  it("never stores secret values in settings-footprints.json", () => {
    const source = `[mcp_servers.github.env]
TOKEN = "secret-source-1"

[shell_environment_policy.set]
API_KEY = "secret-source-2"
`;
    using machine = makeCodexMachine(source);

    machine.sync();

    expect(machine.storedState()).not.toContain("secret");
  });

  it("writes nothing on a second sync", () => {
    using machine = makeCodexMachine('model = "gpt-5.5"\n');
    machine.sync();
    utimesSync(machine.agentFile, new Date(0), new Date(0));
    const before = machine.snapshot();

    machine.sync();

    expect(machine.snapshot()).toEqual(before);
  });

  it("prints nothing about config.toml on a second sync", () => {
    using machine = makeCodexMachine('model = "gpt-5.5"\n');
    machine.sync();

    const { stdout, stderr } = machine.sync();

    expect([...stdout, ...stderr].join("\n")).not.toContain("config.toml");
  });

  it("writes nothing on --dry-run", () => {
    using machine = makeCodexMachine('model = "gpt-5.5"\n');
    machine.sync();
    machine.writeAgentText('model = "gpt-4o"\n');
    const before = machine.snapshot();

    machine.sync("--dry-run");

    expect(machine.snapshot()).toEqual(before);
  });

  it("prints the same warnings on --dry-run as a real sync", () => {
    using machine = makeCodexMachine('model = "gpt-5.5"\n');
    machine.sync();
    machine.writeAgentText('model = "gpt-4o"\n');

    const dryRun = machine.sync("--dry-run");

    expect(dryRun.stderr).toEqual(machine.sync().stderr);
  });

  it("restores source settings, removes extra must-match settings, and keeps agent-only settings after a legacy last sync", () => {
    using machine = makeLegacyUpgradedMachine();

    machine.sync();

    expect(machine.agentSettings()).toEqual({
      model: "gpt-5.5",
      user_key: "keep",
    });
  });

  it("removes a dropped canonical hook block after a legacy last sync", () => {
    using machine = makeLegacyUpgradedMachine();

    machine.sync();

    expect(machine.readAgentText()).not.toContain("[[hooks.PreToolUse]]");
  });

  it("warns on drift after a legacy last sync", () => {
    using machine = makeLegacyUpgradedMachine();

    const { stderr } = machine.sync();

    expect(stderr).toEqual([
      expect.stringContaining(": sandbox_mode "),
      expect.stringContaining(": model "),
    ]);
  });

  it("delivers [[hooks.<Event>]] blocks with zero drift warnings", () => {
    const hook = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;
    using machine = makeCodexMachine(`model = "gpt-5.5"\n\n${hook}`);

    const { stderr } = machine.sync();

    expect(stderr).toEqual([]);
    expect(machine.readAgentText()).toContain("[[hooks.PreToolUse]]");
  });

  it("removes dropped [[hooks.<Event>]] blocks with zero drift warnings", () => {
    const hook = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;
    using machine = makeCodexMachine(`model = "gpt-5.5"\n\n${hook}`);
    machine.sync();
    machine.writeSourceText('model = "gpt-5.5"\n');

    const { stderr } = machine.sync();

    expect(stderr).toEqual([]);
    expect(machine.readAgentText()).not.toContain("[[hooks.PreToolUse]]");
  });

  it("delivers, restores, and enforces quoted-key source settings", () => {
    const source = `[permissions.guarded.filesystem.":workspace_roots"]
"**/.env" = "none"
"." = "write"
":minimal" = "none"
`;
    using machine = makeCodexMachine(source);
    machine.sync();
    machine.writeAgentText(`[permissions.guarded.filesystem.":workspace_roots"]
"**/.env" = "read"
"." = "write"
":minimal" = "none"
"extra.key" = "write"
`);

    machine.sync();

    expect(machine.agentSettings()).toEqual({
      permissions: {
        guarded: {
          filesystem: {
            ":workspace_roots": {
              "**/.env": "none",
              ".": "write",
              ":minimal": "none",
            },
          },
        },
      },
    });
  });

  it("removes a quoted-key source setting when it is dropped from the canonical source", () => {
    using machine = makeCodexMachine(
      `[permissions.guarded.filesystem.":workspace_roots"]\n"**/.env" = "none"\n"." = "write"\n`,
    );
    machine.sync();
    machine.writeSourceText(
      `[permissions.guarded.filesystem.":workspace_roots"]\n"." = "write"\n`,
    );

    machine.sync();

    expect(machine.agentSettings()).toEqual({
      permissions: {
        guarded: {
          filesystem: {
            ":workspace_roots": { ".": "write" },
          },
        },
      },
    });
  });

  it("fails on unsupported [[skills.config]] in source and leaves target untouched", () => {
    using machine = makeCodexMachine('model = "gpt-5.5"\n');
    machine.sync();
    const before = machine.readAgentText();
    machine.writeSourceText(
      'model = "gpt-5.5"\n\n[[skills.config]]\npath = "/x"\n',
    );

    const { stderr, exitCode } = machine.sync();

    expect(exitCode).not.toBe(0);
    expect(stderr.join("\n")).toContain(
      "Unsupported [[skills.config]] (line 3)",
    );
    expect(machine.readAgentText()).toBe(before);
  });

  it("leaves invalid TOML in ~/.codex/config.toml untouched and reports a sanitized error", () => {
    using machine = makeCodexMachine('model = "gpt-5.5"\n');
    machine.sync();
    const broken = 'secret = "TOP_SECRET"\n[broken';
    machine.writeAgentText(broken);

    const { stderr, exitCode } = machine.sync();

    expect(exitCode).not.toBe(0);
    expect(machine.readAgentText()).toBe(broken);
    expect(stderr).toEqual([
      expect.stringMatching(/^error: codex: (?!.*TOP_SECRET).*config\.toml/),
    ]);
  });

  it("leaves target untouched and reports a sanitized error when canonical source TOML is invalid", () => {
    using machine = makeCodexMachine('model = "gpt-5.5"\n');
    machine.sync();
    const before = machine.readAgentText();
    machine.writeSourceText('secret = "SOURCE_SECRET"\n[broken');

    const { stderr, exitCode } = machine.sync();

    expect(exitCode).not.toBe(0);
    expect(machine.readAgentText()).toBe(before);
    expect(stderr).toEqual([
      expect.stringMatching(/^error: codex: (?!.*SOURCE_SECRET).*config\.toml/),
    ]);
  });
});
