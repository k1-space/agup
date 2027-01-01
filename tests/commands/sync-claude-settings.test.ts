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
import { join } from "path";
import { tmpdir } from "os";
import { sync } from "../../src/commands/sync";

// A machine with a canonical Claude settings file, synced through the command
// with its output captured.
function makeMachine(source: unknown) {
  const base = mkdtempSync(join(tmpdir(), "agup-claude-settings-"));
  const agentsHome = join(base, "agents");
  const homeDir = join(base, "home");
  const stateDir = join(base, "state");
  const cacheDir = join(base, "cache");
  const sourceFile = join(agentsHome, "claude", "settings.json");
  const agentFile = join(homeDir, ".claude", "settings.json");
  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  mkdirSync(join(agentsHome, "base", "subagents"), { recursive: true });
  mkdirSync(join(agentsHome, "claude"), { recursive: true });
  mkdirSync(join(homeDir, ".claude"), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), "# base");
  writeFileSync(sourceFile, JSON.stringify(source));
  const xdgCacheHome = process.env["XDG_CACHE_HOME"];
  process.exitCode = 0;

  return {
    sourceFile,
    agentFile,
    // What an agup that did not yet remember settings left behind: the file,
    // and its entry in the list of files agup wrote.
    syncedByOlderAgup(settings: unknown) {
      mkdirSync(stateDir, { recursive: true });
      writeFileSync(agentFile, JSON.stringify(settings, null, 2) + "\n");
      writeFileSync(
        join(stateDir, "managed-files.json"),
        JSON.stringify({ files: [agentFile] }),
      );
    },
    storedState: () =>
      readdirSync(stateDir)
        .map((name) => readFileSync(join(stateDir, name), "utf8"))
        .join("\n"),
    agentSettings: () => JSON.parse(readFileSync(agentFile, "utf8")),
    writeAgentFile: (content: unknown) =>
      writeFileSync(agentFile, JSON.stringify(content)),
    writeSource: (content: unknown) =>
      writeFileSync(sourceFile, JSON.stringify(content)),
    // Every file under the fixture with its content and modification time.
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
      try {
        sync(["--agent", "claude", ...args], {
          agentsHome,
          homeDir,
          stateDir,
          cacheDir,
        });
      } finally {
        console.log = log;
        console.error = error;
      }
      return { stdout, stderr };
    },
    [Symbol.dispose]() {
      process.exitCode = 0;
      if (xdgCacheHome === undefined) delete process.env["XDG_CACHE_HOME"];
      else process.env["XDG_CACHE_HOME"] = xdgCacheHome;
      rmSync(base, { recursive: true });
    },
  };
}

describe("agup sync — Claude's settings", () => {
  it("keeps a setting Claude saved itself", () => {
    using machine = makeMachine({ model: "opus" });
    machine.sync();
    machine.writeAgentFile({ model: "opus", effort: "high" });

    machine.sync();

    expect(machine.agentSettings()).toEqual({ model: "opus", effort: "high" });
  });

  it("names an agent-only setting the first time", () => {
    using machine = makeMachine({ model: "opus" });
    machine.sync();
    machine.writeAgentFile({ model: "opus", effort: "high" });

    const { stdout } = machine.sync();

    expect(stdout.join("\n")).toContain("effort");
  });

  it("does not name an agent-only setting again", () => {
    using machine = makeMachine({ model: "opus" });
    machine.sync();
    machine.writeAgentFile({ model: "opus", effort: "high" });
    machine.sync();

    const { stdout } = machine.sync();

    expect(stdout.join("\n")).not.toContain("effort");
  });

  it("switches a sandbox back on that was switched off", () => {
    using machine = makeMachine({ sandbox: { enabled: true } });
    machine.sync();
    machine.writeAgentFile({ sandbox: { enabled: false } });

    machine.sync();

    expect(machine.agentSettings()).toEqual({ sandbox: { enabled: true } });
  });

  it("warns about drift, naming the file and the setting", () => {
    using machine = makeMachine({ sandbox: { enabled: true } });
    machine.sync();
    machine.writeAgentFile({ sandbox: { enabled: false } });

    const { stderr } = machine.sync();

    expect(stderr).toEqual([
      expect.stringContaining(`${machine.agentFile}: sandbox.enabled`),
    ]);
  });

  it("succeeds when there was drift", () => {
    using machine = makeMachine({ sandbox: { enabled: true } });
    machine.sync();
    machine.writeAgentFile({ sandbox: { enabled: false } });

    machine.sync();

    expect(process.exitCode).toBe(0);
  });

  it("removes what was added to permissions and sandbox", () => {
    using machine = makeMachine({ permissions: { deny: ["Read(.env)"] } });
    machine.sync();
    machine.writeAgentFile({
      permissions: { deny: ["Read(.env)"], defaultMode: "bypassPermissions" },
      sandbox: { enabled: false },
    });

    machine.sync();

    expect(machine.agentSettings()).toEqual({
      permissions: { deny: ["Read(.env)"] },
    });
  });

  it("removes a setting dropped from the source", () => {
    using machine = makeMachine({ model: "opus", theme: "dark" });
    machine.sync();
    machine.writeSource({ model: "opus" });

    machine.sync();

    expect(machine.agentSettings()).toEqual({ model: "opus" });
  });

  it("sees no drift when the cache home moved", () => {
    using machine = makeMachine({ env: { GOCACHE: "$XDG_CACHE_HOME/go" } });
    process.env["XDG_CACHE_HOME"] = "/cache/one";
    machine.sync();
    process.env["XDG_CACHE_HOME"] = "/cache/two";

    const { stderr } = machine.sync();

    expect(stderr).toEqual([]);
  });

  it("writes nothing when the settings are right, whatever their formatting", () => {
    using machine = makeMachine({ model: "opus" });
    machine.sync();
    machine.writeAgentFile({ model: "opus" });
    utimesSync(machine.agentFile, new Date(0), new Date(0));
    const before = machine.snapshot();

    machine.sync();

    expect(machine.snapshot()).toEqual(before);
  });
});

describe("agup sync — Claude's settings without a last sync", () => {
  it("restores a setting that differs after an upgrade from an older agup", () => {
    using machine = makeMachine({ model: "opus" });
    machine.syncedByOlderAgup({ model: "haiku" });

    machine.sync();

    expect(machine.agentSettings()).toEqual({ model: "opus" });
  });

  it("warns about a setting that differs after an upgrade from an older agup", () => {
    using machine = makeMachine({ model: "opus", theme: "dark" });
    machine.syncedByOlderAgup({ model: "haiku", theme: "dark" });

    const { stderr } = machine.sync();

    expect(stderr).toEqual([expect.stringContaining("model")]);
  });

  it("leaves a file agup never wrote alone", () => {
    using machine = makeMachine({ model: "opus" });
    machine.writeAgentFile({ model: "haiku" });

    machine.sync();

    expect(machine.agentSettings()).toEqual({ model: "haiku" });
  });

  it("--force adopts a file agup never wrote, keeping its agent-only settings", () => {
    using machine = makeMachine({ model: "opus" });
    machine.writeAgentFile({ model: "haiku", own: 1 });

    machine.sync("--force");

    expect(machine.agentSettings()).toEqual({ model: "opus", own: 1 });
  });

  it("--force warns about a setting it replaces", () => {
    using machine = makeMachine({ model: "opus" });
    machine.writeAgentFile({ model: "haiku", own: 1 });

    const { stderr } = machine.sync("--force");

    expect(stderr).toEqual([expect.stringContaining("model")]);
  });
});

// Drift, an agent-only setting, and a setting that must match the source.
function makeDriftedMachine() {
  const machine = makeMachine({ model: "opus", sandbox: { enabled: true } });
  machine.sync();
  machine.writeAgentFile({
    model: "haiku",
    sandbox: { enabled: false },
    effort: "high",
  });
  return machine;
}

describe("agup sync --dry-run — Claude's settings", () => {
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

  it("lists the same settings.json lines as a real sync", () => {
    using machine = makeDriftedMachine();
    const settingsLines = (lines: string[]) =>
      lines.filter((line) => line.includes("settings.json"));

    const dryRun = machine.sync("--dry-run");

    expect(settingsLines(dryRun.stdout)).toEqual(
      settingsLines(machine.sync().stdout),
    );
  });

  it("does not list settings.json when it would stay as it is", () => {
    using machine = makeMachine({ model: "opus" });
    machine.sync();

    const { stdout } = machine.sync("--dry-run");

    expect(stdout.join("\n")).not.toContain("settings.json");
  });
});

describe("agup sync — secrets in Claude's settings", () => {
  function syncWithDriftedEnv(...flags: string[]) {
    using machine = makeMachine({ env: { A: "secret-a", B: "secret-b" } });
    machine.sync();
    machine.writeAgentFile({ env: { A: "secret-c", OWN: "secret-d" } });
    const { stdout, stderr } = machine.sync(...flags);
    return { output: [...stdout, ...stderr].join("\n") };
  }

  it.each(["-q", "--force", "-v", "-vv", "--dry-run"])(
    "never prints an environment variable's value with %s",
    (flag) => {
      expect(syncWithDriftedEnv(flag).output).not.toContain("secret");
    },
  );

  it("still names the environment variable that drifted", () => {
    expect(syncWithDriftedEnv().output).toContain("env.A");
  });

  it("stores no setting's value", () => {
    using machine = makeMachine({ env: { TOKEN: "secret-a" } });
    machine.sync();
    machine.writeAgentFile({ env: { TOKEN: "secret-b" }, own: "secret-c" });

    machine.sync();

    expect(machine.storedState()).not.toContain("secret");
  });

  it("does not quote a broken agent file", () => {
    using machine = makeMachine({});
    machine.sync();
    writeFileSync(machine.agentFile, '{"env":{"TOKEN":secret}}');

    const { stderr } = machine.sync();

    expect(stderr.join("\n")).not.toContain("secret");
  });

  it("does not quote a broken source file", () => {
    using machine = makeMachine({});
    writeFileSync(machine.sourceFile, '{"env":{"TOKEN":secret}}');

    const { stderr } = machine.sync();

    expect(stderr.join("\n")).not.toContain("secret");
  });
});

describe("agup sync — a Claude settings file that is not valid JSON", () => {
  const broken = '{"model":';

  it("is left alone, even with --force", () => {
    using machine = makeMachine({ model: "opus" });
    machine.sync();
    writeFileSync(machine.agentFile, broken);

    machine.sync("--force");

    expect(readFileSync(machine.agentFile, "utf8")).toBe(broken);
  });

  it("is named in the error", () => {
    using machine = makeMachine({ model: "opus" });
    machine.sync();
    writeFileSync(machine.agentFile, broken);

    const { stderr } = machine.sync();

    expect(stderr).toEqual([
      expect.stringMatching(/^error: claude: .*settings\.json/),
    ]);
  });

  it("fails the sync", () => {
    using machine = makeMachine({ model: "opus" });
    machine.sync();
    writeFileSync(machine.agentFile, broken);

    machine.sync();

    expect(process.exitCode).toBe(1);
  });
});
