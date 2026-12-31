import { describe, it, expect } from "bun:test";
import {
  mkdtempSync,
  rmSync,
  mkdirSync,
  writeFileSync,
  existsSync,
  readFileSync,
} from "fs";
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

    const cacheFile = join(
      outRoot,
      ".cache",
      "agup",
      ".out",
      "claude",
      "CLAUDE.md",
    );
    const homeSymlink = join(outRoot, ".claude", "CLAUDE.md");
    const manifestFile = join(
      outRoot,
      ".local",
      "state",
      "agup",
      "managed-files.json",
    );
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

    const cacheFile = join(
      outRoot,
      ".cache",
      "agup",
      ".out",
      "claude",
      "CLAUDE.md",
    );
    const homeSymlink = join(outRoot, ".claude", "CLAUDE.md");
    const manifestFile = join(
      outRoot,
      ".local",
      "state",
      "agup",
      "managed-files.json",
    );
    expect(existsSync(cacheFile)).toBe(true);
    expect(existsSync(homeSymlink)).toBe(true);
    expect(existsSync(manifestFile)).toBe(true);
  });

  it("relative --out value produces a symlink whose content is readable", () => {
    using tmp = useTmpDir();
    const agentsHome = makeAgentsHome(tmp.dir);
    const guardrailFallback = join(tmp.dir, "unused-fallback");

    // A plain relative value ("out", no leading cwd/..) run from tmp.dir as
    // cwd: an unresolved --out flows into the symlink's stored target text,
    // which the OS then resolves against the symlink's own directory instead
    // of this cwd, landing on a nonexistent nested path.
    const originalCwd = process.cwd();
    process.chdir(tmp.dir);
    try {
      sync(["--home", agentsHome, "--out", "out"], {
        cacheDir: guardrailFallback,
        homeDir: guardrailFallback,
        stateDir: guardrailFallback,
      });
    } finally {
      process.chdir(originalCwd);
    }

    const outRootAbsolute = join(tmp.dir, "out");
    const cacheFile = join(
      outRootAbsolute,
      ".cache",
      "agup",
      ".out",
      "claude",
      "CLAUDE.md",
    );
    const homeSymlink = join(outRootAbsolute, ".claude", "CLAUDE.md");
    expect(readFileSync(homeSymlink, "utf8")).toBe(
      readFileSync(cacheFile, "utf8"),
    );
  });
});
