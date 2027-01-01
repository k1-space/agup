import { describe, it, expect } from "bun:test";
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
  mkdirSync,
} from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { runSync } from "../../src/lib/sync";
import { readManifest } from "../../src/lib/manifest";

function makeFixture() {
  const root = mkdtempSync(join(tmpdir(), "agup-base-hooks-"));
  const agentsHome = join(root, "agents");
  const homeDir = join(root, "home");
  const cacheDir = join(root, "cache");
  const stateDir = join(root, "state");
  mkdirSync(join(agentsHome, "base", "hooks"), { recursive: true });
  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), "# base\n");

  return {
    agentsHome,
    homeDir,
    cacheDir,
    stateDir,
    manifest: join(stateDir, "managed-files.json"),
    hookSource: join(agentsHome, "base", "hooks", "rtk.sh"),
    hookTargets: {
      claude: join(homeDir, ".claude", "hooks", "rtk.sh"),
      codex: join(homeDir, ".codex", "hooks", "rtk.sh"),
      antigravity: join(
        homeDir,
        ".gemini",
        "antigravity-cli",
        "hooks",
        "rtk.sh",
      ),
    },
    [Symbol.dispose]() {
      rmSync(root, { recursive: true });
    },
  };
}

function config(fix: ReturnType<typeof makeFixture>) {
  return {
    agentsHome: fix.agentsHome,
    cacheDir: fix.cacheDir,
    homeDir: fix.homeDir,
    stateDir: fix.stateDir,
    dryRun: false,
    force: false,
    now: "2026-01-01T00:00:00.000Z",
    agents: [],
  };
}

describe("runSync — base hooks", () => {
  it("delivers each base hook to every selected agent hook directory", () => {
    using fix = makeFixture();
    writeFileSync(fix.hookSource, "#!/bin/sh\necho rtk\n");
    chmodSync(fix.hookSource, 0o755);

    runSync(config(fix));

    expect(readFileSync(fix.hookTargets.claude, "utf8")).toBe(
      "#!/bin/sh\necho rtk\n",
    );
    expect(readFileSync(fix.hookTargets.codex, "utf8")).toBe(
      "#!/bin/sh\necho rtk\n",
    );
    expect(readFileSync(fix.hookTargets.antigravity, "utf8")).toBe(
      "#!/bin/sh\necho rtk\n",
    );
  });

  it("records delivered base hooks in the managed-files manifest", () => {
    using fix = makeFixture();
    writeFileSync(fix.hookSource, "#!/bin/sh\necho rtk\n");

    runSync(config(fix));

    expect(readManifest(fix.manifest).files).toContain(fix.hookTargets.codex);
  });

  it("preserves the source executable mode at each target", () => {
    using fix = makeFixture();
    writeFileSync(fix.hookSource, "#!/bin/sh\necho rtk\n");
    chmodSync(fix.hookSource, 0o755);

    runSync(config(fix));

    expect(statSync(fix.hookTargets.antigravity).mode & 0o777).toBe(0o755);
  });

  it("dry-run reports base hooks without writing them", () => {
    using fix = makeFixture();
    writeFileSync(fix.hookSource, "#!/bin/sh\necho rtk\n");

    const result = runSync({ ...config(fix), dryRun: true });

    expect(existsSync(fix.hookTargets.claude)).toBe(false);
    expect(
      result.ops.some(
        (op) =>
          op.kind === "change" &&
          op.dryRun &&
          op.target === fix.hookTargets.claude,
      ),
    ).toBe(true);
  });
});
