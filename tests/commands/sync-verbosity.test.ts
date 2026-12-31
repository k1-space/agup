import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { sync, SyncArgError } from "../../src/commands/sync";

function useFixture() {
  const base = mkdtempSync(join(tmpdir(), "agup-verbosity-"));
  const agentsHome = join(base, "agents");
  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), "# base");

  return {
    defaults: {
      agentsHome,
      cacheDir: join(base, "cache"),
      homeDir: join(base, "home"),
      stateDir: join(base, "state"),
    },
    [Symbol.dispose]() {
      rmSync(base, { recursive: true });
    },
  };
}

function captureStdout(fn: () => void): string[] {
  const lines: string[] = [];
  const original = console.log;
  console.log = (...args: unknown[]) => {
    lines.push(args.join(" "));
  };
  try {
    fn();
  } finally {
    console.log = original;
  }
  return lines;
}

describe("sync — verbosity flags", () => {
  it("rejects --quiet combined with --verbose as an arg error", () => {
    expect(() => sync(["-q", "-v"])).toThrow(SyncArgError);
  });

  it("rejects --quiet combined with --debug as an arg error", () => {
    expect(() => sync(["--quiet", "-vv"])).toThrow(SyncArgError);
  });

  it("-v shows the resolved roots block", () => {
    using fix = useFixture();
    const out = captureStdout(() =>
      sync(["-v", "--agent", "claude"], fix.defaults),
    );
    expect(out.some((l) => l.includes("AGENTS_HOME"))).toBe(true);
  });

  it("-vv shows the per-step manifest trace", () => {
    using fix = useFixture();
    const out = captureStdout(() =>
      sync(["-vv", "--agent", "claude"], fix.defaults),
    );
    expect(out.some((l) => l.includes("manifest"))).toBe(true);
  });

  it("-vvv is capped at debug (same trace as -vv)", () => {
    using fix = useFixture();
    const out = captureStdout(() =>
      sync(["-vvv", "--agent", "claude"], fix.defaults),
    );
    expect(out.some((l) => l.includes("manifest"))).toBe(true);
  });

  it("--quiet prints no summary line", () => {
    using fix = useFixture();
    const out = captureStdout(() =>
      sync(["-q", "--agent", "claude"], fix.defaults),
    );
    expect(out.some((l) => l.includes("sync complete"))).toBe(false);
  });

  it("default (no flag) prints the summary but no roots block", () => {
    using fix = useFixture();
    const out = captureStdout(() => sync(["--agent", "claude"], fix.defaults));
    expect(out.some((l) => l.includes("sync complete"))).toBe(true);
    expect(out.some((l) => l.includes("AGENTS_HOME"))).toBe(false);
  });
});
