import { describe, it, expect } from "bun:test";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
  existsSync,
  mkdirSync,
} from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { runSync } from "../../src/lib/sync";
import { readManifest } from "../../src/lib/manifest";

function makeFixture() {
  const base = mkdtempSync(join(tmpdir(), "agup-global-policy-"));
  const agentsHome = join(base, "agents");
  const cacheDir = join(base, "cache");
  const homeDir = join(base, "home");
  const stateDir = join(base, "state");

  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), "# base");

  return {
    agentsHome,
    cacheDir,
    homeDir,
    stateDir,
    geminiPolicyTarget: join(homeDir, ".gemini", "policies", "agup.toml"),
    antigravityPolicyTarget: join(
      homeDir,
      ".gemini",
      "policies",
      "agup-antigravity.toml",
    ),
    manifest: join(stateDir, "managed-files.json"),
    writePolicySource(content: string) {
      mkdirSync(join(agentsHome, "gemini", "policies"), { recursive: true });
      writeFileSync(
        join(agentsHome, "gemini", "policies", "agup.toml"),
        content,
      );
    },
    writeAntigravityPolicySource(content: string) {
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
    now: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

const RULE = `[[rule]]\ntoolName = "run_shell_command"\ncommandPrefix = "rm -rf"\ndecision = "deny"\npriority = 100\n`;

describe("runSync — Gemini global policy file", () => {
  it("writes the canonical policy file verbatim to ~/.gemini/policies/agup.toml", () => {
    using fix = makeFixture();
    fix.writePolicySource(RULE);

    runSync(makeConfig(fix));

    expect(readFileSync(fix.geminiPolicyTarget, "utf8")).toBe(RULE);
  });

  it("records the written policy file in the global state manifest", () => {
    using fix = makeFixture();
    fix.writePolicySource(RULE);

    runSync(makeConfig(fix));

    expect(readManifest(fix.manifest).files).toContain(fix.geminiPolicyTarget);
  });

  it("reports changed 0 for the policy file on an unchanged re-run", () => {
    using fix = makeFixture();
    fix.writePolicySource(RULE);

    runSync(makeConfig(fix));
    const second = runSync(makeConfig(fix));

    expect(second.changed).not.toContain(fix.geminiPolicyTarget);
  });

  it("keeps Gemini and Antigravity policies current without perpetual changes", () => {
    using fix = makeFixture();
    const antigravityRule = RULE.replace("rm -rf", "git push");
    fix.writePolicySource(RULE);
    fix.writeAntigravityPolicySource(antigravityRule);

    runSync(makeConfig(fix));
    const second = runSync(makeConfig(fix));

    expect({
      gemini: readFileSync(fix.geminiPolicyTarget, "utf8"),
      antigravity: existsSync(fix.antigravityPolicyTarget)
        ? readFileSync(fix.antigravityPolicyTarget, "utf8")
        : null,
      changed: second.changed.filter(
        (target) =>
          target === fix.geminiPolicyTarget ||
          target === fix.antigravityPolicyTarget,
      ),
    }).toEqual({ gemini: RULE, antigravity: antigravityRule, changed: [] });
  });

  it("dry-run reports the write action without touching disk", () => {
    using fix = makeFixture();
    fix.writePolicySource(RULE);

    const result = runSync(makeConfig(fix, { dryRun: true }));

    expect(
      result.ops.some(
        (o) =>
          o.kind === "change" &&
          o.dryRun &&
          o.target === fix.geminiPolicyTarget,
      ),
    ).toBe(true);
    expect(existsSync(fix.geminiPolicyTarget)).toBe(false);
  });

  it("does not write a policy file for the Claude or Codex adapter", () => {
    using fix = makeFixture();
    fix.writePolicySource(RULE);

    runSync(makeConfig(fix, { agents: ["claude", "codex"] }));

    expect(existsSync(fix.geminiPolicyTarget)).toBe(false);
  });

  it("no policy file written when the canonical source is absent", () => {
    using fix = makeFixture();

    runSync(makeConfig(fix));

    expect(existsSync(fix.geminiPolicyTarget)).toBe(false);
  });

  it("overwrites a stale target with the edited canonical source", () => {
    using fix = makeFixture();
    fix.writePolicySource(RULE);
    runSync(makeConfig(fix));

    const edited = `${RULE}\n[[rule]]\ntoolName = "run_shell_command"\ncommandPrefix = "git push"\ndecision = "ask_user"\npriority = 50\n`;
    fix.writePolicySource(edited);
    const result = runSync(makeConfig(fix));

    expect(readFileSync(fix.geminiPolicyTarget, "utf8")).toBe(edited);
    expect(result.changed).toContain(fix.geminiPolicyTarget);
  });
});
