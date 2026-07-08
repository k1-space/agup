import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { syncLocal, type SyncLocalConfig } from "../../src/lib/sync-local";
import { readManifest } from "../../src/lib/manifest";
import { splitFrontmatter } from "../../src/lib/rule";

const CANONICAL = `---
name: reviewer
description: Reviews the diff
color: purple
internal_notes: strip me
---
# Reviewer

Do the review.
`;

function makeFixture() {
  const base = mkdtempSync(join(tmpdir(), "agup-gemini-subagents-"));
  const agentsHome = join(base, "agents");
  const projectRoot = join(base, "project");

  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  mkdirSync(join(agentsHome, "base", "subagents"), { recursive: true });
  mkdirSync(join(projectRoot, ".git", "info"), { recursive: true });
  writeFileSync(join(projectRoot, ".git", "info", "exclude"), "");
  writeFileSync(join(agentsHome, "base", "subagents", "reviewer.md"), CANONICAL);

  return {
    agentsHome,
    projectRoot,
    geminiDir: join(projectRoot, ".gemini", "agents"),
    manifest: join(projectRoot, ".claude", "managed-files.json"),
    [Symbol.dispose]() {
      rmSync(base, { recursive: true });
    },
  };
}

function config(fix: ReturnType<typeof makeFixture>): SyncLocalConfig {
  return { agentsHome: fix.agentsHome, projectRoot: fix.projectRoot, dryRun: false, force: false };
}

function parsedFrontmatter(markdown: string): unknown {
  const { frontmatter } = splitFrontmatter(markdown);
  return frontmatter === null ? {} : Bun.YAML.parse(frontmatter);
}

describe("syncLocal — Gemini subagents", () => {
  it("writes a frontmatter reduced to the Gemini allowlist", () => {
    using fix = makeFixture();

    syncLocal(config(fix));

    expect(parsedFrontmatter(readFileSync(join(fix.geminiDir, "reviewer.md"), "utf8"))).toEqual({
      name: "reviewer",
      description: "Reviews the diff",
    });
  });

  it("preserves the canonical body as the system prompt", () => {
    using fix = makeFixture();

    syncLocal(config(fix));

    expect(splitFrontmatter(readFileSync(join(fix.geminiDir, "reviewer.md"), "utf8")).body).toBe(
      "# Reviewer\n\nDo the review.\n",
    );
  });

  it("reports the unchanged reduced subagent as not changed on a second run", () => {
    using fix = makeFixture();

    syncLocal(config(fix));
    const second = syncLocal(config(fix));

    expect(second.changed).not.toContain(join(fix.geminiDir, "reviewer.md"));
  });

  it("leaves a foreign file in .gemini/agents byte-identical", () => {
    using fix = makeFixture();
    mkdirSync(fix.geminiDir, { recursive: true });
    writeFileSync(join(fix.geminiDir, "custom.md"), "# My own gemini agent\n");

    syncLocal(config(fix));

    expect(readFileSync(join(fix.geminiDir, "custom.md"), "utf8")).toBe("# My own gemini agent\n");
  });

  it("records the managed Gemini subagent in managed-files.json", () => {
    using fix = makeFixture();

    syncLocal(config(fix));

    expect(readManifest(fix.manifest).files).toContain(join(fix.geminiDir, "reviewer.md"));
  });
});
