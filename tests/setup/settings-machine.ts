import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "fs";
import { dirname, join } from "path";
import { tmpdir } from "os";
import { sync } from "../../src/commands/sync";
import type { AgentAdapter } from "../../src/lib/adapter";

// A machine with a canonical settings file for one agent, synced through the
// command with its output captured.
export function makeSettingsMachine(adapter: AgentAdapter, source: unknown) {
  const base = mkdtempSync(join(tmpdir(), `agup-${adapter.name}-settings-`));
  const agentsHome = join(base, "agents");
  const homeDir = join(base, "home");
  const stateDir = join(base, "state");
  const cacheDir = join(base, "cache");
  const sourceFile = adapter.settingsSource(agentsHome);
  const agentFile = adapter.settingsTarget(homeDir);
  if (sourceFile === null || agentFile === null)
    throw new TypeError(`${adapter.name} has no settings file`);
  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  mkdirSync(join(agentsHome, "base", "subagents"), { recursive: true });
  mkdirSync(dirname(sourceFile), { recursive: true });
  mkdirSync(dirname(agentFile), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), "# base");
  writeFileSync(sourceFile, JSON.stringify(source));
  const xdgCacheHome = process.env["XDG_CACHE_HOME"];
  process.exitCode = 0;

  return {
    homeDir,
    sourceFile,
    agentFile,
    // What an agup that did not yet remember settings left behind: the file,
    // its entry in the list of files agup wrote, and whatever that agup stored
    // about the sync.
    syncedByOlderAgup(settings: unknown, storedLastSync?: unknown) {
      mkdirSync(stateDir, { recursive: true });
      writeFileSync(agentFile, JSON.stringify(settings, null, 2) + "\n");
      writeFileSync(
        join(stateDir, "managed-files.json"),
        JSON.stringify({ files: [agentFile] }),
      );
      writeFileSync(
        join(stateDir, "settings-footprints.json"),
        JSON.stringify({ [agentFile]: storedLastSync }),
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
        sync(["--agent", adapter.name, ...args], {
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
