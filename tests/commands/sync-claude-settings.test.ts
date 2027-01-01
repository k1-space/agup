import { describe, it, expect } from "bun:test";
import {
  existsSync,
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
  const liveFile = join(homeDir, ".claude", "settings.json");
  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  mkdirSync(join(agentsHome, "base", "subagents"), { recursive: true });
  mkdirSync(join(agentsHome, "claude"), { recursive: true });
  mkdirSync(join(homeDir, ".claude"), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), "# base");
  writeFileSync(sourceFile, JSON.stringify(source));
  const xdgCacheHome = process.env["XDG_CACHE_HOME"];
  process.exitCode = 0;

  return {
    homeDir,
    sourceFile,
    liveFile,
    footprints: join(stateDir, "settings-footprints.json"),
    manifest: join(stateDir, "managed-files.json"),
    live: () => JSON.parse(readFileSync(liveFile, "utf8")),
    writeLive: (content: unknown) =>
      writeFileSync(liveFile, JSON.stringify(content)),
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

const keptLine =
  "  kept     settings.json  not managed by agup: modelSettings.opus.effort";

describe("agup sync — Claude settings changed outside agup", () => {
  it("keeps a setting Claude added and mentions it on the first sync only", () => {
    using machine = makeMachine({ model: "opus" });
    machine.sync();
    machine.writeLive({
      model: "opus",
      modelSettings: { opus: { effort: "high" } },
    });

    const first = machine.sync();
    const second = machine.sync();

    expect({
      live: machine.live(),
      mentions: [first, second].map(({ stdout }) => stdout.includes(keptLine)),
      stderr: [...first.stderr, ...second.stderr],
    }).toEqual({
      live: { model: "opus", modelSettings: { opus: { effort: "high" } } },
      mentions: [true, false],
      stderr: [],
    });
  });

  it("restores an outside change with a warning that leaves the exit code at zero", () => {
    using machine = makeMachine({ sandbox: { enabled: true } });
    machine.sync();
    machine.writeLive({ sandbox: { enabled: false } });

    const { stderr } = machine.sync();

    expect([machine.live(), stderr, process.exitCode]).toEqual([
      { sandbox: { enabled: true } },
      [
        `warning: ${machine.liveFile}: sandbox.enabled was changed outside agup; source value restored. Old: false. New: true.`,
      ],
      0,
    ]);
  });

  it("removes what was added to permissions and sandbox", () => {
    using machine = makeMachine({ permissions: { deny: ["Read(.env)"] } });
    machine.sync();
    machine.writeLive({
      permissions: { deny: ["Read(.env)"], defaultMode: "bypassPermissions" },
      sandbox: { enabled: false },
    });

    const { stderr } = machine.sync();

    expect([machine.live(), stderr]).toEqual([
      { permissions: { deny: ["Read(.env)"] } },
      [
        `warning: ${machine.liveFile}: permissions.defaultMode was added outside agup; removed. Old: "bypassPermissions".`,
        `warning: ${machine.liveFile}: sandbox.enabled was added outside agup; removed. Old: false.`,
      ],
    ]);
  });

  it("removes a setting dropped from the source that is still as agup wrote it", () => {
    using machine = makeMachine({ model: "opus", theme: "dark" });
    machine.sync();
    machine.writeSource({ model: "opus" });

    const { stderr } = machine.sync();

    expect([machine.live(), stderr]).toEqual([{ model: "opus" }, []]);
  });

  it("warns on the first sync after an upgrade, when nothing is recorded yet", () => {
    using machine = makeMachine({ model: "opus" });
    machine.sync();
    rmSync(machine.footprints);
    machine.writeLive({ model: "haiku" });

    const { stderr } = machine.sync();

    expect(stderr).toEqual([
      `warning: ${machine.liveFile}: model was changed outside agup; source value restored. Old: "haiku". New: "opus".`,
    ]);
  });

  it("--force adopts a file agup never wrote, warning about what it replaces", () => {
    using machine = makeMachine({ model: "opus" });
    machine.writeLive({ model: "haiku", mine: 1 });

    const { stderr } = machine.sync("--force");

    expect([machine.live(), stderr]).toEqual([
      { model: "opus", mine: 1 },
      [
        `warning: ${machine.liveFile}: model was changed outside agup; source value restored. Old: "haiku". New: "opus".`,
      ],
    ]);
  });

  it("--force ignores what was recorded for a file that is no longer agup's", () => {
    using machine = makeMachine({ model: "opus" });
    machine.sync();
    rmSync(machine.manifest);
    machine.writeSource({ model: "sonnet" });

    const { stderr } = machine.sync("--force");

    expect(stderr).toEqual([
      `warning: ${machine.liveFile}: model was changed outside agup; source value restored. Old: "opus". New: "sonnet".`,
    ]);
  });

  it("writes nothing on a second sync, whatever formatting the tool left", () => {
    using machine = makeMachine({ model: "opus" });
    machine.sync();
    machine.writeLive({ model: "opus" });
    utimesSync(machine.liveFile, new Date(0), new Date(0));
    const before = machine.snapshot();

    const { stderr } = machine.sync();

    expect([machine.snapshot(), stderr]).toEqual([before, []]);
  });

  it("--dry-run reports what a sync would and writes nothing", () => {
    using machine = makeMachine({ model: "opus" });
    machine.sync();
    machine.writeLive({
      model: "haiku",
      modelSettings: { opus: { effort: "high" } },
    });
    const before = machine.snapshot();

    const dry = machine.sync("--dry-run");
    const after = machine.snapshot();
    const real = machine.sync();

    const settingsLines = (lines: string[]) =>
      lines.filter((line) => line.includes("settings.json"));
    expect({
      files: after,
      stderr: dry.stderr,
      stdout: settingsLines(dry.stdout),
    }).toEqual({
      files: before,
      stderr: real.stderr,
      stdout: settingsLines(real.stdout),
    });
  });

  it("--dry-run does not report settings.json when it would stay as it is", () => {
    using machine = makeMachine({ model: "opus" });
    machine.sync();

    const { stdout } = machine.sync("--dry-run");

    expect(stdout.filter((line) => line.includes("settings.json"))).toEqual([]);
  });

  it("treats a moved cache home as a change of the source", () => {
    using machine = makeMachine({ env: { GOCACHE: "$XDG_CACHE_HOME/go" } });
    process.env["XDG_CACHE_HOME"] = "/cache/one";
    machine.sync();
    process.env["XDG_CACHE_HOME"] = "/cache/two";

    const { stderr } = machine.sync();

    expect([machine.live(), stderr]).toEqual([
      { env: { GOCACHE: "/cache/two/go" } },
      [],
    ]);
  });

  it.each(["-q", "--force", "-v", "-vv", "--dry-run"])(
    "never prints an env value with %s",
    (flag) => {
      using machine = makeMachine({ env: { A: "secret-a", B: "secret-b" } });
      machine.sync();
      machine.writeLive({ env: { A: "secret-c", MINE: "secret-d" } });

      const { stdout, stderr } = machine.sync(flag);

      const output = [...stdout, ...stderr].join("\n");
      expect([output.includes("env.A"), output.includes("secret")]).toEqual([
        true,
        false,
      ]);
    },
  );

  it("fails on a live file that is not valid JSON, leaving it alone", () => {
    using machine = makeMachine({ model: "opus" });
    machine.sync();
    const broken = '{"env":{"TOKEN":secret}}';
    writeFileSync(machine.liveFile, broken);

    const { stderr } = machine.sync("--force");

    expect([
      readFileSync(machine.liveFile, "utf8"),
      stderr,
      process.exitCode,
    ]).toEqual([
      broken,
      [
        `error: claude: ${machine.liveFile} is not a valid JSON object; settings were left unchanged. Fix the file and sync again.`,
      ],
      1,
    ]);
  });

  it("does not quote a source file that is not valid JSON", () => {
    using machine = makeMachine({});
    writeFileSync(machine.sourceFile, '{"env":{"TOKEN":secret}}');

    const { stderr } = machine.sync();

    expect([stderr, existsSync(machine.liveFile)]).toEqual([
      [
        `error: claude: ${machine.sourceFile} is not a valid JSON object; settings were left unchanged. Fix the file and sync again.`,
      ],
      false,
    ]);
  });
});
