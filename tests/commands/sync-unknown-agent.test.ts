import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { sync, SyncArgError } from "../../src/commands/sync";

function useTmpDir() {
  const dir = mkdtempSync(join(tmpdir(), "agup-unknown-agent-"));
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
  return home;
}

describe("sync — unknown --agent", () => {
  it("rejects an --agent value that matches no known adapter", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const stateDir = join(tmp.dir, "state");
    const cacheDir = join(tmp.dir, "cache");
    const homeDir = join(tmp.dir, "home");

    expect(() =>
      sync(["--home", agentsHome, "--agent", "nope"], {
        stateDir,
        cacheDir,
        homeDir,
      }),
    ).toThrow(SyncArgError);
  });

  it("rejects gemini like any unknown agent, naming only the supported ones", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const stateDir = join(tmp.dir, "state");
    const cacheDir = join(tmp.dir, "cache");
    const homeDir = join(tmp.dir, "home");

    expect(() =>
      sync(["--home", agentsHome, "--agent", "gemini"], {
        stateDir,
        cacheDir,
        homeDir,
      }),
    ).toThrow(
      new SyncArgError(
        'unknown agent "gemini" — valid agents are: claude, codex, antigravity',
      ),
    );
  });

  it("still syncs when --agent names a valid adapter", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const stateDir = join(tmp.dir, "state");
    const cacheDir = join(tmp.dir, "cache");
    const homeDir = join(tmp.dir, "home");

    sync(["--home", agentsHome, "--agent", "claude"], {
      stateDir,
      cacheDir,
      homeDir,
    });

    const cacheFile = join(cacheDir, "claude", "CLAUDE.md");
    expect(existsSync(cacheFile)).toBe(true);
  });

  it("syncs antigravity when given --agent antigravity", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const stateDir = join(tmp.dir, "state");
    const cacheDir = join(tmp.dir, "cache");
    const homeDir = join(tmp.dir, "home");

    sync(["--home", agentsHome, "--agent", "antigravity"], {
      stateDir,
      cacheDir,
      homeDir,
    });

    const cacheFile = join(cacheDir, "antigravity", "AGENTS.md");
    expect(existsSync(cacheFile)).toBe(true);
  });
});
