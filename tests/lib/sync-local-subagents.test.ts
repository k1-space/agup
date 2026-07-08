import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { syncLocal, type SyncLocalConfig } from "../../src/lib/sync-local";
import { readManifest } from "../../src/lib/manifest";
import { CODEX_ADAPTER } from "../../src/lib/adapter";

function makeFixture() {
  const base = mkdtempSync(join(tmpdir(), "agup-subagents-"));
  const agentsHome = join(base, "agents");
  const projectRoot = join(base, "project");

  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  mkdirSync(join(agentsHome, "base", "subagents"), { recursive: true });
  mkdirSync(join(agentsHome, "claude", "rules"), { recursive: true });
  mkdirSync(join(projectRoot, ".git", "info"), { recursive: true });
  writeFileSync(join(projectRoot, ".git", "info", "exclude"), "");

  return {
    agentsHome,
    projectRoot,
    canonicalSubagent: join(agentsHome, "base", "subagents", "reviewer.md"),
    agentsDir: join(projectRoot, ".claude", "agents"),
    manifest: join(projectRoot, ".claude", "managed-files.json"),
    [Symbol.dispose]() {
      rmSync(base, { recursive: true });
    },
  };
}

function makeConfig(
  fix: ReturnType<typeof makeFixture>,
  overrides: Partial<SyncLocalConfig> = {},
): SyncLocalConfig {
  return {
    agentsHome: fix.agentsHome,
    projectRoot: fix.projectRoot,
    dryRun: false,
    force: false,
    ...overrides,
  };
}

describe("syncLocal — Claude subagents", () => {
  it("overwrites a stale managed subagent with the canonical markdown verbatim", () => {
    using fix = makeFixture();
    writeFileSync(fix.canonicalSubagent, "# Reviewer\ncanonical body\n");
    mkdirSync(fix.agentsDir, { recursive: true });
    writeFileSync(join(fix.agentsDir, "reviewer.md"), "# Reviewer\nSTALE hand-written\n");

    syncLocal(makeConfig(fix));

    expect(readFileSync(join(fix.agentsDir, "reviewer.md"), "utf8")).toBe(
      "# Reviewer\ncanonical body\n",
    );
  });

  it("leaves a foreign subagent file byte-identical", () => {
    using fix = makeFixture();
    writeFileSync(fix.canonicalSubagent, "# Reviewer\ncanonical body\n");
    mkdirSync(fix.agentsDir, { recursive: true });
    writeFileSync(join(fix.agentsDir, "custom.md"), "# My own agent\n");

    syncLocal(makeConfig(fix));

    expect(readFileSync(join(fix.agentsDir, "custom.md"), "utf8")).toBe("# My own agent\n");
  });

  it("records the managed subagent in managed-files.json", () => {
    using fix = makeFixture();
    writeFileSync(fix.canonicalSubagent, "# Reviewer\ncanonical body\n");

    syncLocal(makeConfig(fix));

    expect(readManifest(fix.manifest).files).toContain(join(fix.agentsDir, "reviewer.md"));
  });

  it("does not record a foreign subagent file in managed-files.json", () => {
    using fix = makeFixture();
    writeFileSync(fix.canonicalSubagent, "# Reviewer\ncanonical body\n");
    mkdirSync(fix.agentsDir, { recursive: true });
    writeFileSync(join(fix.agentsDir, "custom.md"), "# My own agent\n");

    syncLocal(makeConfig(fix));

    expect(readManifest(fix.manifest).files).not.toContain(join(fix.agentsDir, "custom.md"));
  });

  it("first run writes the edited canonical content verbatim", () => {
    using fix = makeFixture();
    writeFileSync(fix.canonicalSubagent, "# Reviewer\nedited\n");

    const result = syncLocal(makeConfig(fix));

    expect(result.changed).toContain(join(fix.agentsDir, "reviewer.md"));
  });

  it("second run reports the unchanged subagent as not changed", () => {
    using fix = makeFixture();
    writeFileSync(fix.canonicalSubagent, "# Reviewer\nedited\n");

    syncLocal(makeConfig(fix));
    const second = syncLocal(makeConfig(fix));

    expect(second.changed).not.toContain(join(fix.agentsDir, "reviewer.md"));
  });

  it("dry-run reports the intended Claude write without mutating the filesystem", () => {
    using fix = makeFixture();
    writeFileSync(fix.canonicalSubagent, "# Reviewer\ncanonical body\n");
    mkdirSync(fix.agentsDir, { recursive: true });
    writeFileSync(join(fix.agentsDir, "reviewer.md"), "# Reviewer\nSTALE\n");

    const result = syncLocal(makeConfig(fix, { dryRun: true }));

    expect(result.actions).toContain(`WRITE ${join(fix.agentsDir, "reviewer.md")}`);
    expect(readFileSync(join(fix.agentsDir, "reviewer.md"), "utf8")).toBe("# Reviewer\nSTALE\n");
    expect(existsSync(fix.manifest)).toBe(false);
  });

  it("materializes no subagents for Codex (transform out of scope)", () => {
    using fix = makeFixture();
    expect(CODEX_ADAPTER.subagentsTargetDir(fix.projectRoot)).toBeNull();
  });
});
