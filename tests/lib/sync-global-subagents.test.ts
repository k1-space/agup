import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { runSync } from "../../src/lib/sync";
import { readManifest } from "../../src/lib/manifest";

function makeFixture() {
  const base = mkdtempSync(join(tmpdir(), "agup-global-subagents-"));
  const agentsHome = join(base, "agents");
  const cacheDir = join(base, "cache");
  const homeDir = join(base, "home");
  const stateDir = join(base, "state");

  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  mkdirSync(join(agentsHome, "base", "subagents"), { recursive: true });
  mkdirSync(join(agentsHome, "claude", "rules"), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), "# base");

  return {
    agentsHome,
    cacheDir,
    homeDir,
    stateDir,
    codexToml: (slug: string) => join(homeDir, ".codex", "agents", `${slug}.toml`),
    manifest: join(stateDir, "managed-files.json"),
    writeSubagent(slug: string, content: string) {
      writeFileSync(join(agentsHome, "base", "subagents", `${slug}.md`), content);
    },
    [Symbol.dispose]() {
      rmSync(base, { recursive: true });
    },
  };
}

function makeConfig(
  fix: ReturnType<typeof makeFixture>,
  overrides: Partial<{ dryRun: boolean; agents: string[] }> = {},
) {
  return {
    agentsHome: fix.agentsHome,
    cacheDir: fix.cacheDir,
    homeDir: fix.homeDir,
    stateDir: fix.stateDir,
    dryRun: false,
    force: false,
    agents: new Array<string>(),
    ...overrides,
  };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function tomlField(path: string, key: string): unknown {
  const parsed: unknown = Bun.TOML.parse(readFileSync(path, "utf8"));
  if (!isRecord(parsed)) throw new Error("expected TOML table");
  return parsed[key];
}

const REVIEWER = `---
name: reviewer
description: Reviews the diff
effort: high
---
# Reviewer

Do the thing.
`;

describe("runSync — Codex global subagents", () => {
  it("writes each canonical subagent to the global ~/.codex/agents/<slug>.toml", () => {
    using fix = makeFixture();
    fix.writeSubagent("reviewer", REVIEWER);

    runSync(makeConfig(fix));

    expect(tomlField(fix.codexToml("reviewer"), "model_reasoning_effort")).toBe("high");
  });

  it("records the written Codex TOML in the global state manifest", () => {
    using fix = makeFixture();
    fix.writeSubagent("reviewer", REVIEWER);

    runSync(makeConfig(fix));

    expect(readManifest(fix.manifest).files).toContain(fix.codexToml("reviewer"));
  });

  it("reports changed 0 for the Codex TOML on an unchanged re-run", () => {
    using fix = makeFixture();
    fix.writeSubagent("reviewer", REVIEWER);

    runSync(makeConfig(fix));
    const second = runSync(makeConfig(fix));

    expect(second.changed).not.toContain(fix.codexToml("reviewer"));
  });

  it("dry-run reports the Codex write action without touching disk", () => {
    using fix = makeFixture();
    fix.writeSubagent("reviewer", REVIEWER);

    const result = runSync(makeConfig(fix, { dryRun: true }));

    expect(result.actions).toContain(`WRITE ${fix.codexToml("reviewer")}`);
    expect(existsSync(fix.codexToml("reviewer"))).toBe(false);
  });

  it("does not write a Codex TOML for the Claude adapter", () => {
    using fix = makeFixture();
    fix.writeSubagent("reviewer", REVIEWER);

    runSync(makeConfig(fix, { agents: ["claude"] }));

    expect(existsSync(fix.codexToml("reviewer"))).toBe(false);
  });

  it("skips the file and records an error naming subagent, target, and value for an out-of-set effort", () => {
    using fix = makeFixture();
    fix.writeSubagent(
      "reviewer",
      `---\nname: reviewer\ndescription: Reviews the diff\neffort: extreme\n---\n# body\n`,
    );

    const result = runSync(makeConfig(fix, { agents: ["codex"] }));

    expect(existsSync(fix.codexToml("reviewer"))).toBe(false);
    expect(result.errors).toEqual([
      `subagent "reviewer": effort "extreme" is invalid for target "codex"`,
    ]);
  });

  it("still writes a valid subagent when a sibling has an invalid effort", () => {
    using fix = makeFixture();
    fix.writeSubagent(
      "reviewer",
      `---\nname: reviewer\ndescription: Reviews the diff\neffort: extreme\n---\n# body\n`,
    );
    fix.writeSubagent("implementer", REVIEWER);

    runSync(makeConfig(fix, { agents: ["codex"] }));

    expect(existsSync(fix.codexToml("reviewer"))).toBe(false);
    expect(existsSync(fix.codexToml("implementer"))).toBe(true);
  });
});
