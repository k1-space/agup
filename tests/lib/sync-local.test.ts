import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { syncLocal, type SyncLocalConfig } from "../../src/lib/sync-local";
import { SyncLocalError } from "../../src/lib/sync-local";

function makeFixture(opts: { withGit?: boolean } = {}) {
  const base = mkdtempSync(join(tmpdir(), "agup-synclocal-"));
  const agentsHome = join(base, "agents");
  const projectRoot = join(base, "project");

  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  mkdirSync(join(agentsHome, "claude", "rules"), { recursive: true });
  mkdirSync(projectRoot, { recursive: true });

  if (opts.withGit !== false) {
    mkdirSync(join(projectRoot, ".git", "info"), { recursive: true });
    writeFileSync(join(projectRoot, ".git", "info", "exclude"), "");
  }

  return {
    agentsHome,
    projectRoot,
    rulesDir: join(projectRoot, ".claude", "rules"),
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

describe("syncLocal", () => {
  it("errors when projectRoot has no .git directory", () => {
    const fix = makeFixture({ withGit: false });
    try {
      expect(() => syncLocal(makeConfig(fix))).toThrow(SyncLocalError);
    } finally {
      fix[Symbol.dispose]();
    }
  });

  it("copies base rules into .claude/rules/ with agup- prefix", () => {
    const fix = makeFixture();
    try {
      writeFileSync(join(fix.agentsHome, "base", "rules", "testing.md"), "# TST\nbody");

      const result = syncLocal(makeConfig(fix));

      expect(result.changed).toContain(join(fix.rulesDir, "agup-testing.md"));
      expect(existsSync(join(fix.rulesDir, "agup-testing.md"))).toBe(true);
    } finally {
      fix[Symbol.dispose]();
    }
  });

  it("copies claude-specific rules into .claude/rules/ with agup- prefix", () => {
    const fix = makeFixture();
    try {
      writeFileSync(join(fix.agentsHome, "claude", "rules", "style.md"), "# Style\nbody");

      const result = syncLocal(makeConfig(fix));

      expect(result.changed).toContain(join(fix.rulesDir, "agup-style.md"));
    } finally {
      fix[Symbol.dispose]();
    }
  });

  it("written files contain agup:composed sentinel", () => {
    const fix = makeFixture();
    try {
      writeFileSync(join(fix.agentsHome, "base", "rules", "coding.md"), "# Coding");

      syncLocal(makeConfig(fix));

      const content = readFileSync(join(fix.rulesDir, "agup-coding.md"), "utf8");
      expect(content).toContain("<!-- agup:composed -->");
    } finally {
      fix[Symbol.dispose]();
    }
  });

  it("written files contain agup:provenance comment with source path", () => {
    const fix = makeFixture();
    try {
      const sourcePath = join(fix.agentsHome, "base", "rules", "coding.md");
      writeFileSync(sourcePath, "# Coding");

      syncLocal(makeConfig(fix));

      const content = readFileSync(join(fix.rulesDir, "agup-coding.md"), "utf8");
      expect(content).toContain(`<!-- agup:provenance ${sourcePath} -->`);
    } finally {
      fix[Symbol.dispose]();
    }
  });

  it("filters out rules whose providers list excludes claude", () => {
    const fix = makeFixture();
    try {
      writeFileSync(
        join(fix.agentsHome, "base", "rules", "gemini-only.md"),
        "---\nproviders: [gemini]\n---\n# Gemini",
      );

      const result = syncLocal(makeConfig(fix));

      expect(result.changed).not.toContain(join(fix.rulesDir, "agup-gemini-only.md"));
      expect(existsSync(join(fix.rulesDir, "agup-gemini-only.md"))).toBe(false);
    } finally {
      fix[Symbol.dispose]();
    }
  });

  it("copies rules with empty providers list", () => {
    const fix = makeFixture();
    try {
      writeFileSync(join(fix.agentsHome, "base", "rules", "universal.md"), "# Universal");

      const result = syncLocal(makeConfig(fix));

      expect(result.changed).toContain(join(fix.rulesDir, "agup-universal.md"));
    } finally {
      fix[Symbol.dispose]();
    }
  });

  it("copies rules that explicitly include claude in providers", () => {
    const fix = makeFixture();
    try {
      writeFileSync(
        join(fix.agentsHome, "base", "rules", "claudeonly.md"),
        "---\nproviders: [claude]\n---\n# Claude",
      );

      const result = syncLocal(makeConfig(fix));

      expect(result.changed).toContain(join(fix.rulesDir, "agup-claudeonly.md"));
    } finally {
      fix[Symbol.dispose]();
    }
  });

  it("skips existing file without sentinel and warns", () => {
    const fix = makeFixture();
    try {
      mkdirSync(fix.rulesDir, { recursive: true });
      writeFileSync(join(fix.agentsHome, "base", "rules", "existing.md"), "# Existing");
      writeFileSync(join(fix.rulesDir, "agup-existing.md"), "# user-owned content");

      const result = syncLocal(makeConfig(fix));

      expect(result.skipped).toContain(join(fix.rulesDir, "agup-existing.md"));
      expect(readFileSync(join(fix.rulesDir, "agup-existing.md"), "utf8")).toBe(
        "# user-owned content",
      );
    } finally {
      fix[Symbol.dispose]();
    }
  });

  it("with --force overwrites existing file without sentinel", () => {
    const fix = makeFixture();
    try {
      mkdirSync(fix.rulesDir, { recursive: true });
      writeFileSync(join(fix.agentsHome, "base", "rules", "existing.md"), "# Existing");
      writeFileSync(join(fix.rulesDir, "agup-existing.md"), "# user-owned content");

      syncLocal(makeConfig(fix, { force: true }));

      const content = readFileSync(join(fix.rulesDir, "agup-existing.md"), "utf8");
      expect(content).toContain("<!-- agup:composed -->");
    } finally {
      fix[Symbol.dispose]();
    }
  });

  it("overwrites existing file that already has the sentinel (managed)", () => {
    const fix = makeFixture();
    try {
      mkdirSync(fix.rulesDir, { recursive: true });
      writeFileSync(join(fix.agentsHome, "base", "rules", "managed.md"), "# Updated");
      writeFileSync(join(fix.rulesDir, "agup-managed.md"), "<!-- agup:composed -->\n# Old");

      const result = syncLocal(makeConfig(fix));

      expect(result.changed).toContain(join(fix.rulesDir, "agup-managed.md"));
    } finally {
      fix[Symbol.dispose]();
    }
  });

  it("appends agup-* to .git/info/exclude", () => {
    const fix = makeFixture();
    try {
      writeFileSync(join(fix.agentsHome, "base", "rules", "rule.md"), "# Rule");

      syncLocal(makeConfig(fix));

      const exclude = readFileSync(join(fix.projectRoot, ".git", "info", "exclude"), "utf8");
      expect(exclude).toContain("agup-*");
    } finally {
      fix[Symbol.dispose]();
    }
  });

  it("does not duplicate agup-* in .git/info/exclude on re-run", () => {
    const fix = makeFixture();
    try {
      writeFileSync(join(fix.agentsHome, "base", "rules", "rule.md"), "# Rule");

      syncLocal(makeConfig(fix));
      syncLocal(makeConfig(fix));

      const exclude = readFileSync(join(fix.projectRoot, ".git", "info", "exclude"), "utf8");
      expect(exclude.split("agup-*").length - 1).toBe(1);
    } finally {
      fix[Symbol.dispose]();
    }
  });

  it("reports count of synced rules", () => {
    const fix = makeFixture();
    try {
      writeFileSync(join(fix.agentsHome, "base", "rules", "a.md"), "# A");
      writeFileSync(join(fix.agentsHome, "base", "rules", "b.md"), "# B");

      const result = syncLocal(makeConfig(fix));

      expect(result.changed.length).toBe(2);
    } finally {
      fix[Symbol.dispose]();
    }
  });

  it("dry-run returns planned actions without writing files", () => {
    const fix = makeFixture();
    try {
      writeFileSync(join(fix.agentsHome, "base", "rules", "dry.md"), "# Dry");

      const result = syncLocal(makeConfig(fix, { dryRun: true }));

      expect(result.actions.length).toBeGreaterThan(0);
      expect(existsSync(join(fix.rulesDir, "agup-dry.md"))).toBe(false);
    } finally {
      fix[Symbol.dispose]();
    }
  });

  it("dry-run does not modify .git/info/exclude", () => {
    const fix = makeFixture();
    try {
      writeFileSync(join(fix.agentsHome, "base", "rules", "dry.md"), "# Dry");
      const excludeBefore = readFileSync(join(fix.projectRoot, ".git", "info", "exclude"), "utf8");

      syncLocal(makeConfig(fix, { dryRun: true }));

      const excludeAfter = readFileSync(join(fix.projectRoot, ".git", "info", "exclude"), "utf8");
      expect(excludeAfter).toBe(excludeBefore);
    } finally {
      fix[Symbol.dispose]();
    }
  });
});
