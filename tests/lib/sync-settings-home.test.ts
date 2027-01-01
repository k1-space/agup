import { describe, it, expect } from "bun:test";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
  mkdirSync,
} from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { runSync } from "../../src/lib/sync";

function makeFixture(claudeSettings: unknown) {
  const base = mkdtempSync(join(tmpdir(), "agup-settings-home-"));
  const agentsHome = join(base, "agents");
  const homeDir = join(base, "home");
  const cacheHome = join(base, "xdg-cache");
  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  mkdirSync(join(agentsHome, "base", "subagents"), { recursive: true });
  mkdirSync(join(agentsHome, "claude"), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), "# base");
  writeFileSync(
    join(agentsHome, "claude", "settings.json"),
    JSON.stringify(claudeSettings),
  );
  return {
    homeDir,
    cacheHome,
    sync() {
      runSync({
        agentsHome,
        cacheDir: join(base, "cache"),
        homeDir,
        cacheHome,
        stateDir: join(base, "state"),
        dryRun: false,
        force: false,
        agents: ["claude"],
        now: "2026-01-01T00:00:00.000Z",
      });
      return JSON.parse(
        readFileSync(join(homeDir, ".claude", "settings.json"), "utf8"),
      );
    },
    [Symbol.dispose]() {
      rmSync(base, { recursive: true });
    },
  };
}

describe("Claude settings resolve $HOME and $XDG_CACHE_HOME at sync", () => {
  it("resolves $HOME in an env value to the home the settings are written for", () => {
    using fix = makeFixture({ env: { GOPATH: "$HOME/.cache/agents/go" } });

    const written = fix.sync();

    expect(written.env.GOPATH).toBe(join(fix.homeDir, ".cache/agents/go"));
  });

  it("resolves ${HOME} the same as $HOME", () => {
    using fix = makeFixture({
      env: { UV_CACHE_DIR: "${HOME}/.cache/agents/uv" },
    });

    const written = fix.sync();

    expect(written.env.UV_CACHE_DIR).toBe(
      join(fix.homeDir, ".cache/agents/uv"),
    );
  });

  it("resolves $HOME inside nested arrays", () => {
    using fix = makeFixture({
      sandbox: { filesystem: { allowWrite: ["/tmp", "$HOME/.cache/agents"] } },
    });

    const written = fix.sync();

    expect(written.sandbox.filesystem.allowWrite).toEqual([
      "/tmp",
      join(fix.homeDir, ".cache/agents"),
    ]);
  });

  it("passes every other variable through for the agent to resolve at runtime", () => {
    using fix = makeFixture({
      sandbox: {
        filesystem: { allowWrite: ["$TMPDIR", "${XDG_DATA_HOME}/x"] },
      },
    });

    const written = fix.sync();

    expect(written.sandbox.filesystem.allowWrite).toEqual([
      "$TMPDIR",
      "${XDG_DATA_HOME}/x",
    ]);
  });

  it("resolves $XDG_CACHE_HOME to the cache home the settings are written for", () => {
    using fix = makeFixture({ env: { GOCACHE: "$XDG_CACHE_HOME/agents/go" } });

    const written = fix.sync();

    expect(written.env.GOCACHE).toBe(join(fix.cacheHome, "agents/go"));
  });

  it("leaves names that merely start with HOME alone", () => {
    using fix = makeFixture({ env: { A: "$HOMEDIR/x", B: "$HOME_X" } });

    const written = fix.sync();

    expect(written.env).toEqual({ A: "$HOMEDIR/x", B: "$HOME_X" });
  });

  it("does not rewrite keys", () => {
    using fix = makeFixture({ env: { $HOME: "kept" } });

    const written = fix.sync();

    expect(Object.keys(written.env)).toEqual(["$HOME"]);
  });
});
