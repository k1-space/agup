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

const REVIEWER = `---
name: reviewer
description: Reviews the diff
---
# Reviewer

Do the thing.
`;

const HAND_WRITTEN = "HAND-WRITTEN - must not be clobbered\n";
const POLICY_RULE = `[[rule]]\ntoolName = "run_shell_command"\ncommandPrefix = "rm -rf"\ndecision = "deny"\npriority = 100\n`;

function makeFixture() {
  const base = mkdtempSync(join(tmpdir(), "agup-sync-ownership-"));
  const agentsHome = join(base, "agents");
  const cacheDir = join(base, "cache");
  const homeDir = join(base, "home");
  const stateDir = join(base, "state");

  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  mkdirSync(join(agentsHome, "base", "subagents"), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), "# base");

  return {
    agentsHome,
    cacheDir,
    homeDir,
    stateDir,
    claudeMd: join(homeDir, ".claude", "agents", "reviewer.md"),
    antigravityPolicy: join(
      homeDir,
      ".gemini",
      "policies",
      "agup-antigravity.toml",
    ),
    writeSubagent(content: string) {
      writeFileSync(
        join(agentsHome, "base", "subagents", "reviewer.md"),
        content,
      );
    },
    writePolicySource(content: string) {
      mkdirSync(join(agentsHome, "antigravity", "policies"), {
        recursive: true,
      });
      writeFileSync(
        join(agentsHome, "antigravity", "policies", "agup.toml"),
        content,
      );
    },
    [Symbol.dispose]() {
      rmSync(base, { recursive: true });
    },
  };
}

function makeConfig(
  fix: ReturnType<typeof makeFixture>,
  overrides: Partial<{ force: boolean; agents: string[] }> = {},
) {
  return {
    agentsHome: fix.agentsHome,
    cacheDir: fix.cacheDir,
    homeDir: fix.homeDir,
    stateDir: fix.stateDir,
    dryRun: false,
    force: false,
    agents: new Array<string>(),
    now: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("runSync — subagent ownership guard (#96)", () => {
  it("preserves a hand-written file at a managed subagent target without --force", () => {
    using fix = makeFixture();
    fix.writeSubagent(REVIEWER);
    mkdirSync(join(fix.homeDir, ".claude", "agents"), { recursive: true });
    writeFileSync(fix.claudeMd, HAND_WRITTEN);

    runSync(makeConfig(fix, { agents: ["claude"] }));

    expect(readFileSync(fix.claudeMd, "utf8")).toBe(HAND_WRITTEN);
  });

  it("records the skipped foreign subagent target and warns naming it", () => {
    using fix = makeFixture();
    fix.writeSubagent(REVIEWER);
    mkdirSync(join(fix.homeDir, ".claude", "agents"), { recursive: true });
    writeFileSync(fix.claudeMd, HAND_WRITTEN);

    const result = runSync(makeConfig(fix, { agents: ["claude"] }));

    expect(result.skipped).toContain(fix.claudeMd);
    expect(result.warnings.some((w) => w.includes(fix.claudeMd))).toBe(true);
  });

  it("replaces a hand-written subagent target when --force is set", () => {
    using fix = makeFixture();
    fix.writeSubagent(REVIEWER);
    mkdirSync(join(fix.homeDir, ".claude", "agents"), { recursive: true });
    writeFileSync(fix.claudeMd, HAND_WRITTEN);

    runSync(makeConfig(fix, { agents: ["claude"], force: true }));

    expect(readFileSync(fix.claudeMd, "utf8")).toBe(REVIEWER);
  });

  it("overwrites its own previously-written subagent target normally on a later sync", () => {
    using fix = makeFixture();
    fix.writeSubagent(REVIEWER);
    runSync(makeConfig(fix, { agents: ["claude"] }));

    const edited = REVIEWER.replace("Do the thing.", "Do the other thing.");
    fix.writeSubagent(edited);
    runSync(makeConfig(fix, { agents: ["claude"] }));

    expect(readFileSync(fix.claudeMd, "utf8")).toBe(edited);
  });
});

describe("runSync — policy ownership guard (#96)", () => {
  it("preserves a hand-written file at a managed policy target without --force", () => {
    using fix = makeFixture();
    fix.writePolicySource(POLICY_RULE);
    mkdirSync(join(fix.homeDir, ".gemini", "policies"), { recursive: true });
    writeFileSync(fix.antigravityPolicy, HAND_WRITTEN);

    runSync(makeConfig(fix, { agents: ["antigravity"] }));

    expect(readFileSync(fix.antigravityPolicy, "utf8")).toBe(HAND_WRITTEN);
  });

  it("records the skipped foreign policy target and warns naming it", () => {
    using fix = makeFixture();
    fix.writePolicySource(POLICY_RULE);
    mkdirSync(join(fix.homeDir, ".gemini", "policies"), { recursive: true });
    writeFileSync(fix.antigravityPolicy, HAND_WRITTEN);

    const result = runSync(makeConfig(fix, { agents: ["antigravity"] }));

    expect(result.skipped).toContain(fix.antigravityPolicy);
    expect(result.warnings.some((w) => w.includes(fix.antigravityPolicy))).toBe(
      true,
    );
  });

  it("replaces a hand-written policy target when --force is set", () => {
    using fix = makeFixture();
    fix.writePolicySource(POLICY_RULE);
    mkdirSync(join(fix.homeDir, ".gemini", "policies"), { recursive: true });
    writeFileSync(fix.antigravityPolicy, HAND_WRITTEN);

    runSync(makeConfig(fix, { agents: ["antigravity"], force: true }));

    expect(readFileSync(fix.antigravityPolicy, "utf8")).toBe(POLICY_RULE);
  });

  it("overwrites its own previously-written policy target normally on a later sync", () => {
    using fix = makeFixture();
    fix.writePolicySource(POLICY_RULE);
    runSync(makeConfig(fix, { agents: ["antigravity"] }));

    const edited = POLICY_RULE.replace("priority = 100", "priority = 200");
    fix.writePolicySource(edited);
    runSync(makeConfig(fix, { agents: ["antigravity"] }));

    expect(readFileSync(fix.antigravityPolicy, "utf8")).toBe(edited);
  });
});
