import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { sync } from "../../src/commands/sync";

function useTmpDir() {
  const dir = mkdtempSync(join(tmpdir(), "agup-out-wiring-"));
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

function withEnv(value: string | undefined, fn: () => void): void {
  const original = process.env["AGUP_OUT"];
  if (value === undefined) {
    delete process.env["AGUP_OUT"];
  } else {
    process.env["AGUP_OUT"] = value;
  }
  try {
    fn();
  } finally {
    if (original === undefined) {
      delete process.env["AGUP_OUT"];
    } else {
      process.env["AGUP_OUT"] = original;
    }
  }
}

describe("sync — AGUP_OUT wiring", () => {
  it("--out flag redirects cacheDir/homeDir/stateDir under the given root", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const outRoot = join(tmp.dir, "out");
    // Guardrail defaults: if --out wiring regresses, this falls back to a tmp
    // dir rather than the real machine home.
    const guardrailFallback = join(tmp.dir, "unused-fallback");

    sync(["--home", agentsHome, "--out", outRoot], {
      cacheDir: guardrailFallback,
      homeDir: guardrailFallback,
      stateDir: guardrailFallback,
    });

    const cacheFile = join(outRoot, ".cache", "agup", ".out", "claude", "CLAUDE.md");
    const homeSymlink = join(outRoot, ".claude", "CLAUDE.md");
    const manifestFile = join(outRoot, ".local", "state", "agup", "managed-files.json");
    expect(existsSync(cacheFile)).toBe(true);
    expect(existsSync(homeSymlink)).toBe(true);
    expect(existsSync(manifestFile)).toBe(true);
  });

  it("AGUP_OUT env redirects cacheDir/homeDir/stateDir under the given root", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const outRoot = join(tmp.dir, "out");
    const guardrailFallback = join(tmp.dir, "unused-fallback");

    withEnv(outRoot, () => {
      sync(["--home", agentsHome], {
        cacheDir: guardrailFallback,
        homeDir: guardrailFallback,
        stateDir: guardrailFallback,
      });
    });

    const cacheFile = join(outRoot, ".cache", "agup", ".out", "claude", "CLAUDE.md");
    const homeSymlink = join(outRoot, ".claude", "CLAUDE.md");
    const manifestFile = join(outRoot, ".local", "state", "agup", "managed-files.json");
    expect(existsSync(cacheFile)).toBe(true);
    expect(existsSync(homeSymlink)).toBe(true);
    expect(existsSync(manifestFile)).toBe(true);
  });
});
