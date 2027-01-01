import { describe, it, expect } from "bun:test";
import {
  mkdtempSync,
  rmSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
} from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { sync } from "../../src/commands/sync";

// A machine whose canonical Claude settings point GOCACHE at the XDG cache
// home, with XDG_CACHE_HOME set to `xdg` for the duration of the fixture.
function makeMachine(xdg: string | undefined) {
  const base = mkdtempSync(join(tmpdir(), "agup-cache-home-"));
  const agentsHome = join(base, "agents");
  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  mkdirSync(join(agentsHome, "claude"), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), "# base");
  writeFileSync(
    join(agentsHome, "claude", "settings.json"),
    JSON.stringify({ env: { GOCACHE: "$XDG_CACHE_HOME/agents/go" } }),
  );
  const original = process.env["XDG_CACHE_HOME"];
  if (xdg === undefined) delete process.env["XDG_CACHE_HOME"];
  else process.env["XDG_CACHE_HOME"] = xdg;
  const home = join(base, "home");
  return {
    base,
    home,
    syncedGocache(extraArgs: string[] = []): string {
      sync(["--home", agentsHome, "--agent", "claude", ...extraArgs], {
        cacheDir: join(base, "agup-cache"),
        homeDir: home,
        stateDir: join(base, "state"),
      });
      const settingsHome = extraArgs.includes("--out")
        ? extraArgs[extraArgs.indexOf("--out") + 1]!
        : home;
      const written = JSON.parse(
        readFileSync(join(settingsHome, ".claude", "settings.json"), "utf8"),
      );
      return written.env.GOCACHE;
    },
    [Symbol.dispose]() {
      if (original === undefined) delete process.env["XDG_CACHE_HOME"];
      else process.env["XDG_CACHE_HOME"] = original;
      rmSync(base, { recursive: true });
    },
  };
}

describe("sync — XDG cache home for Claude settings", () => {
  it("uses XDG_CACHE_HOME when it is set to an absolute path", () => {
    using machine = makeMachine("/var/cache/me");

    expect(machine.syncedGocache()).toBe("/var/cache/me/agents/go");
  });

  it("falls back to $HOME/.cache when XDG_CACHE_HOME is unset", () => {
    using machine = makeMachine(undefined);

    expect(machine.syncedGocache()).toBe(
      join(machine.home, ".cache/agents/go"),
    );
  });

  it("falls back to $HOME/.cache when XDG_CACHE_HOME is empty", () => {
    using machine = makeMachine("");

    expect(machine.syncedGocache()).toBe(
      join(machine.home, ".cache/agents/go"),
    );
  });

  it("ignores a relative XDG_CACHE_HOME, as the XDG spec requires", () => {
    using machine = makeMachine("relative/cache");

    expect(machine.syncedGocache()).toBe(
      join(machine.home, ".cache/agents/go"),
    );
  });

  it("keeps a redirected --out run self-contained even when XDG_CACHE_HOME is set", () => {
    using machine = makeMachine("/var/cache/me");
    const out = join(machine.base, "out");

    expect(machine.syncedGocache(["--out", out])).toBe(
      join(out, ".cache/agents/go"),
    );
  });
});
