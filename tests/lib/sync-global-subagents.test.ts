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
import { splitFrontmatter } from "../../src/lib/rule";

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
    codexToml: (slug: string) =>
      join(homeDir, ".codex", "agents", `${slug}.toml`),
    claudeMd: (slug: string) =>
      join(homeDir, ".claude", "agents", `${slug}.md`),
    antigravityMd: (slug: string) =>
      join(homeDir, ".gemini", "config", "agents", slug, "agent.md"),
    manifest: join(stateDir, "managed-files.json"),
    writeSubagent(slug: string, content: string) {
      writeFileSync(
        join(agentsHome, "base", "subagents", `${slug}.md`),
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

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function tomlField(path: string, key: string): unknown {
  const parsed: unknown = Bun.TOML.parse(readFileSync(path, "utf8"));
  if (!isRecord(parsed)) throw new Error("expected TOML table");
  return parsed[key];
}

function parsedFrontmatter(path: string): unknown {
  const { frontmatter } = splitFrontmatter(readFileSync(path, "utf8"));
  return frontmatter === null ? {} : Bun.YAML.parse(frontmatter);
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

    expect(tomlField(fix.codexToml("reviewer"), "model_reasoning_effort")).toBe(
      "high",
    );
  });

  it("records the written Codex TOML in the global state manifest", () => {
    using fix = makeFixture();
    fix.writeSubagent("reviewer", REVIEWER);

    runSync(makeConfig(fix));

    expect(readManifest(fix.manifest).files).toContain(
      fix.codexToml("reviewer"),
    );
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

    expect(
      result.ops.some(
        (o) =>
          o.kind === "change" &&
          o.dryRun &&
          o.target === fix.codexToml("reviewer"),
      ),
    ).toBe(true);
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

describe("runSync — Claude global subagents", () => {
  it("writes each canonical subagent verbatim to the global ~/.claude/agents/<slug>.md", () => {
    using fix = makeFixture();
    fix.writeSubagent("reviewer", REVIEWER);

    runSync(makeConfig(fix));

    expect(readFileSync(fix.claudeMd("reviewer"), "utf8")).toBe(REVIEWER);
  });

  it("records the written Claude markdown in the global state manifest", () => {
    using fix = makeFixture();
    fix.writeSubagent("reviewer", REVIEWER);

    runSync(makeConfig(fix));

    expect(readManifest(fix.manifest).files).toContain(
      fix.claudeMd("reviewer"),
    );
  });

  it("reports changed 0 for the Claude markdown on an unchanged re-run", () => {
    using fix = makeFixture();
    fix.writeSubagent("reviewer", REVIEWER);

    runSync(makeConfig(fix));
    const second = runSync(makeConfig(fix));

    expect(second.changed).not.toContain(fix.claudeMd("reviewer"));
  });

  it("dry-run reports the Claude write action without touching disk", () => {
    using fix = makeFixture();
    fix.writeSubagent("reviewer", REVIEWER);

    const result = runSync(makeConfig(fix, { dryRun: true }));

    expect(
      result.ops.some(
        (o) =>
          o.kind === "change" &&
          o.dryRun &&
          o.target === fix.claudeMd("reviewer"),
      ),
    ).toBe(true);
    expect(existsSync(fix.claudeMd("reviewer"))).toBe(false);
  });
});

describe("runSync — Antigravity global subagents", () => {
  it("writes each canonical subagent to the global ~/.gemini/config/agents/<slug>/agent.md, allowlist-reduced", () => {
    using fix = makeFixture();
    fix.writeSubagent(
      "reviewer",
      `---\nname: reviewer\ndescription: Reviews the diff\ncolor: purple\n---\n# Reviewer\n`,
    );

    runSync(makeConfig(fix));

    const frontmatter = parsedFrontmatter(fix.antigravityMd("reviewer"));
    expect(frontmatter).toEqual({
      name: "reviewer",
      description: "Reviews the diff",
    });
  });

  it("records the written Antigravity markdown in the global state manifest", () => {
    using fix = makeFixture();
    fix.writeSubagent("reviewer", REVIEWER);

    runSync(makeConfig(fix));

    expect(readManifest(fix.manifest).files).toContain(
      fix.antigravityMd("reviewer"),
    );
  });

  it("reports changed 0 for the Antigravity markdown on an unchanged re-run", () => {
    using fix = makeFixture();
    fix.writeSubagent("reviewer", REVIEWER);

    runSync(makeConfig(fix));
    const second = runSync(makeConfig(fix));

    expect(second.changed).not.toContain(fix.antigravityMd("reviewer"));
  });

  it("dry-run reports the Antigravity write action without touching disk", () => {
    using fix = makeFixture();
    fix.writeSubagent("reviewer", REVIEWER);

    const result = runSync(makeConfig(fix, { dryRun: true }));

    expect(
      result.ops.some(
        (o) =>
          o.kind === "change" &&
          o.dryRun &&
          o.target === fix.antigravityMd("reviewer"),
      ),
    ).toBe(true);
    expect(existsSync(fix.antigravityMd("reviewer"))).toBe(false);
  });

  it("dry-run reports stale subagent removal without deleting the target or manifest entry", () => {
    using fix = makeFixture();
    fix.writeSubagent("reviewer", REVIEWER);
    runSync(makeConfig(fix, { agents: ["antigravity"] }));
    rmSync(join(fix.agentsHome, "base", "subagents", "reviewer.md"));

    const result = runSync(
      makeConfig(fix, { agents: ["antigravity"], dryRun: true }),
    );

    expect(
      result.ops.some(
        (o) =>
          o.kind === "change" &&
          o.dryRun &&
          o.target === fix.antigravityMd("reviewer"),
      ),
    ).toBe(true);
    expect(existsSync(fix.antigravityMd("reviewer"))).toBe(true);
    expect(readManifest(fix.manifest).files).toContain(
      fix.antigravityMd("reviewer"),
    );
  });
});

describe("runSync — per-target effort isolation across adapters", () => {
  it("still writes the Claude and Antigravity global files when only the Codex effort is out-of-set", () => {
    using fix = makeFixture();
    fix.writeSubagent(
      "reviewer",
      `---\nname: reviewer\ndescription: Reviews the diff\neffort: extreme\n---\n# body\n`,
    );

    const result = runSync(makeConfig(fix));

    expect(existsSync(fix.codexToml("reviewer"))).toBe(false);
    expect(existsSync(fix.claudeMd("reviewer"))).toBe(true);
    expect(existsSync(fix.antigravityMd("reviewer"))).toBe(true);
    expect(result.errors).toEqual([
      `subagent "reviewer": effort "extreme" is invalid for target "codex"`,
    ]);
  });
});
