import { describe, it, expect } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { tmpdir } from "os";
import { runSync } from "../../src/lib/sync";

function write(path: string, content: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

// A machine with every kind of file agup delivers, for every agent.
function makeFixture() {
  const root = mkdtempSync(join(tmpdir(), "agup-dry-run-"));
  const agentsHome = join(root, "agents");
  const homeDir = join(root, "home");
  const source = (path: string) => join(agentsHome, path);
  write(source("base/instructions.md"), "# base\n");
  write(source("base/rules/style.md"), "# style\n");
  write(source("base/hooks/rtk.sh"), "#!/bin/sh\n");
  write(
    source("base/subagents/reviewer.md"),
    "---\nname: reviewer\ndescription: Reviews\n---\n# body\n",
  );
  write(source("claude/settings.json"), '{"model":"opus"}');
  write(source("codex/config.toml"), 'model = "m"\n');
  write(source("antigravity/settings.json"), '{"a":1}');
  write(source("antigravity/policies/agup.toml"), "# policy\n");

  const config = {
    agentsHome,
    homeDir,
    cacheDir: join(root, "cache"),
    stateDir: join(root, "state"),
    force: false,
    agents: new Array<string>(),
    now: "2026-01-01T00:00:00.000Z",
  };
  // What a run says it changed or would change, and what it skips.
  const outcome = (dryRun: boolean) => {
    const { ops, skipped } = runSync({ ...config, dryRun });
    return {
      changed: ops.flatMap((op) =>
        op.kind === "change" && op.changed ? [op.target] : [],
      ),
      skipped,
    };
  };
  return {
    source,
    home: (path: string) => join(homeDir, path),
    dryRun: () => outcome(true),
    sync: () => outcome(false),
    [Symbol.dispose]() {
      rmSync(root, { recursive: true });
    },
  };
}

describe("runSync — dry run", () => {
  it("reports no file as changed when everything is up to date", () => {
    using fix = makeFixture();
    fix.sync();

    expect(fix.dryRun()).toEqual({ changed: [], skipped: [] });
  });

  it("predicts the first sync", () => {
    using fix = makeFixture();

    const predicted = fix.dryRun();

    expect(predicted).toEqual(fix.sync());
  });

  it.each([
    "base/instructions.md",
    "base/hooks/rtk.sh",
    "codex/config.toml",
    "antigravity/settings.json",
    "antigravity/policies/agup.toml",
  ])("predicts the sync after %s changed", (path) => {
    using fix = makeFixture();
    fix.sync();
    write(fix.source(path), path.endsWith(".json") ? '{"a":2}' : "# new\n");

    const predicted = fix.dryRun();

    expect([predicted.changed.length > 0, predicted]).toEqual([
      true,
      fix.sync(),
    ]);
  });

  it("predicts the sync after a subagent changed", () => {
    using fix = makeFixture();
    fix.sync();
    write(
      fix.source("base/subagents/reviewer.md"),
      "---\nname: reviewer\ndescription: Reviews\n---\n# new body\n",
    );

    const predicted = fix.dryRun();

    expect([predicted.changed.length, predicted]).toEqual([3, fix.sync()]);
  });

  it("does not report a dropped subagent whose file is already gone", () => {
    using fix = makeFixture();
    fix.sync();
    rmSync(fix.source("base/subagents/reviewer.md"));
    rmSync(fix.home(".claude/agents/reviewer.md"));

    const predicted = fix.dryRun();

    expect([predicted.changed.length, predicted]).toEqual([2, fix.sync()]);
  });

  it("predicts a missing instructions link", () => {
    using fix = makeFixture();
    fix.sync();
    rmSync(fix.home(".claude/CLAUDE.md"));

    expect(fix.dryRun().changed).toEqual([fix.home(".claude/CLAUDE.md")]);
  });

  it("predicts that a regular file at the instructions path is skipped", () => {
    using fix = makeFixture();
    write(fix.home(".claude/CLAUDE.md"), "by hand");

    const predicted = fix.dryRun();

    expect([predicted.skipped, predicted]).toEqual([
      [fix.home(".claude/CLAUDE.md")],
      fix.sync(),
    ]);
  });
});
