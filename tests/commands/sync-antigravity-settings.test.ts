import { describe, it, expect } from "bun:test";
import { readFileSync, utimesSync, writeFileSync } from "fs";
import { join } from "path";
import { ANTIGRAVITY_ADAPTER } from "../../src/lib/adapter";
import { makeSettingsMachine } from "../setup/settings-machine";

function makeMachine(source: unknown) {
  return makeSettingsMachine(ANTIGRAVITY_ADAPTER, source);
}

const ADDED_TO_MUST_MATCH_SETTINGS: [string, unknown][] = [
  ["permissions", { allow: ["command(rm)"] }],
  ["enableTerminalSandbox", false],
  ["toolPermission", "always-proceed"],
  ["agentMode", "accept-edits"],
  ["allowNonWorkspaceAccess", true],
  ["sandboxProxy", { http: { address: "proxy:3128" } }],
];

// Drift, an agent-only setting, and a setting that must match the source.
function makeDriftedMachine() {
  const machine = makeMachine({ model: "pro", enableTerminalSandbox: true });
  machine.sync();
  machine.writeAgentFile({
    model: "flash",
    enableTerminalSandbox: false,
    trustedWorkspaces: ["/work"],
  });
  return machine;
}

describe("agup sync — Antigravity's settings", () => {
  it("restores a source setting that was changed", () => {
    using machine = makeMachine({ model: "pro" });
    machine.sync();
    machine.writeAgentFile({ model: "flash" });

    machine.sync();

    expect(machine.agentSettings()).toEqual({ model: "pro" });
  });

  it("restores a source setting that was removed", () => {
    using machine = makeMachine({ model: "pro" });
    machine.sync();
    machine.writeAgentFile({});

    machine.sync();

    expect(machine.agentSettings()).toEqual({ model: "pro" });
  });

  it("warns about a changed source setting with its old and new value", () => {
    using machine = makeMachine({ model: "pro" });
    machine.sync();
    machine.writeAgentFile({ model: "flash" });

    const { stderr } = machine.sync();

    expect(stderr).toEqual([
      expect.stringMatching(/: model .*Old: "flash"\. New: "pro"\./),
    ]);
  });

  it("warns about a removed source setting with its old and new value", () => {
    using machine = makeMachine({ model: "pro" });
    machine.sync();
    machine.writeAgentFile({});

    const { stderr } = machine.sync();

    expect(stderr).toEqual([
      expect.stringMatching(/: model .*Old: not set\. New: "pro"\./),
    ]);
  });

  it("keeps trusted workspaces and other agent-only settings", () => {
    using machine = makeMachine({ model: "pro" });
    machine.sync();
    const settings = {
      model: "pro",
      trustedWorkspaces: ["/work"],
      theme: "dark",
    };
    machine.writeAgentFile(settings);

    machine.sync();

    expect(machine.agentSettings()).toEqual(settings);
  });

  it("mentions agent-only settings once", () => {
    using machine = makeMachine({ model: "pro" });
    machine.sync();
    machine.writeAgentFile({
      model: "pro",
      trustedWorkspaces: ["/work"],
      theme: "dark",
    });

    const mentions = [machine.sync(), machine.sync()].map(({ stdout }) =>
      stdout.filter((line) => line.includes("agent-only")),
    );

    expect(mentions).toEqual([
      [expect.stringContaining("trustedWorkspaces, theme")],
      [],
    ]);
  });

  it.each(ADDED_TO_MUST_MATCH_SETTINGS)(
    "removes %s when the source lacks it",
    (key, value) => {
      using machine = makeMachine({ model: "pro" });
      machine.sync();
      machine.writeAgentFile({ model: "pro", [key]: value });

      machine.sync();

      expect(machine.agentSettings()).toEqual({ model: "pro" });
    },
  );

  it.each(ADDED_TO_MUST_MATCH_SETTINGS)(
    "warns when it removes %s",
    (key, value) => {
      using machine = makeMachine({ model: "pro" });
      machine.sync();
      machine.writeAgentFile({ model: "pro", [key]: value });

      const { stderr } = machine.sync();

      expect(stderr).toEqual([
        expect.stringMatching(new RegExp(`: ${key}.* was added .*removed\\.`)),
      ]);
    },
  );

  it("removes what was added next to the source's own permissions", () => {
    const source = { permissions: { allow: ["command(ls)"] } };
    using machine = makeMachine(source);
    machine.sync();
    machine.writeAgentFile({
      permissions: { allow: ["command(ls)"], ask: ["command(rm)"] },
    });

    machine.sync();

    expect(machine.agentSettings()).toEqual(source);
  });

  it("restores a setting whose name contains dots", () => {
    const source = {
      modelSettings: { "gemini-3.7-flash": { effort: "high" } },
    };
    using machine = makeMachine(source);
    machine.sync();
    machine.writeAgentFile({
      modelSettings: { "gemini-3.7-flash": { effort: "low" } },
    });

    machine.sync();

    expect(machine.agentSettings()).toEqual(source);
  });

  it("replaces $HOME in the source", () => {
    using machine = makeMachine({ trustedWorkspaces: ["$HOME/work"] });

    machine.sync();

    expect(machine.agentSettings()).toEqual({
      trustedWorkspaces: [join(machine.homeDir, "work")],
    });
  });

  it("brings a file agup never wrote in line without --force", () => {
    using machine = makeMachine({ enableTerminalSandbox: true });
    machine.writeAgentFile({
      enableTerminalSandbox: false,
      trustedWorkspaces: ["/work"],
    });

    machine.sync();

    expect(machine.agentSettings()).toEqual({
      enableTerminalSandbox: true,
      trustedWorkspaces: ["/work"],
    });
  });
});

describe("agup sync — Antigravity's settings, synced again", () => {
  // In line with the source, then saved by Antigravity in its own formatting.
  function makeSyncedMachine() {
    const settings = { model: "pro", trustedWorkspaces: ["/work"] };
    const machine = makeMachine({ model: "pro" });
    machine.writeAgentFile(settings);
    machine.sync();
    machine.writeAgentFile(settings);
    return machine;
  }

  it("writes nothing", () => {
    using machine = makeSyncedMachine();
    utimesSync(machine.agentFile, new Date(0), new Date(0));
    const before = machine.snapshot();

    machine.sync();

    expect(machine.snapshot()).toEqual(before);
  });

  it("prints nothing about settings", () => {
    using machine = makeSyncedMachine();

    const { stdout, stderr } = machine.sync();

    expect([...stdout, ...stderr].join("\n")).not.toContain("settings.json");
  });
});

describe("agup sync --dry-run — Antigravity's settings", () => {
  it("writes nothing", () => {
    using machine = makeDriftedMachine();
    const before = machine.snapshot();

    machine.sync("--dry-run");

    expect(machine.snapshot()).toEqual(before);
  });

  it("warns about the same drift as a real sync", () => {
    using machine = makeDriftedMachine();

    const dryRun = machine.sync("--dry-run");

    expect(dryRun.stderr).toEqual(machine.sync().stderr);
  });
});

// An older agup stored only the paths it had written.
describe("agup sync — Antigravity's settings after an older agup", () => {
  function makeUpgradedMachine() {
    const machine = makeMachine({ model: "pro" });
    machine.syncedByOlderAgup(
      { model: "flash", theme: "dark" },
      { paths: ["model", "theme"] },
    );
    return machine;
  }

  it("warns about a source setting that differs", () => {
    using machine = makeUpgradedMachine();

    const { stderr } = machine.sync();

    expect(stderr).toEqual([expect.stringContaining(": model ")]);
  });

  it("keeps a setting the source lacks, whoever wrote it", () => {
    using machine = makeUpgradedMachine();

    machine.sync();

    expect(machine.agentSettings()).toEqual({ model: "pro", theme: "dark" });
  });
});

describe("agup sync — an Antigravity settings file that is not valid JSON", () => {
  const broken = '{"sandboxProxy":secret}';

  it("is left alone", () => {
    using machine = makeMachine({ model: "pro" });
    machine.sync();
    writeFileSync(machine.agentFile, broken);

    machine.sync();

    expect(readFileSync(machine.agentFile, "utf8")).toBe(broken);
  });

  it("is named in the error, but not quoted", () => {
    using machine = makeMachine({ model: "pro" });
    machine.sync();
    writeFileSync(machine.agentFile, broken);

    const { stderr } = machine.sync();

    expect(stderr).toEqual([
      expect.stringMatching(
        /^error: antigravity: (?!.*secret).*settings\.json/,
      ),
    ]);
  });
});

describe("agup sync — secrets in Antigravity's sandbox proxy", () => {
  function syncWithDriftedProxy(...flags: string[]) {
    const http = { address: "proxy:3128", certFile: "/proxy-ca.pem" };
    using machine = makeMachine({
      sandboxProxy: {
        http: { ...http, username: "secret-a", password: "secret-b" },
        list: ["secret-c"],
      },
    });
    machine.sync();
    machine.writeAgentFile({
      sandboxProxy: {
        http: { ...http, username: "secret-d", password: "secret-e" },
        list: ["secret-f"],
      },
    });
    const { stdout, stderr } = machine.sync(...flags);
    return [...stdout, ...stderr].join("\n");
  }

  it.each([[[]], [["-vv"]], [["--dry-run"]]])(
    "never prints a value with flags %j",
    (flags) => {
      expect(syncWithDriftedProxy(...flags)).not.toContain("secret");
    },
  );

  it("still names the settings that drifted", () => {
    expect(
      syncWithDriftedProxy()
        .match(/sandboxProxy[.\w]+/g)
        ?.toSorted(),
    ).toEqual([
      "sandboxProxy.http.password",
      "sandboxProxy.http.username",
      "sandboxProxy.list",
    ]);
  });
});
