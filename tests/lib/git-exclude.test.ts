import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { ensureGitExclude } from "../../src/lib/git-exclude";

describe("ensureGitExclude", () => {
  it("appends pattern when .git/info/exclude is empty", () => {
    const base = mkdtempSync(join(tmpdir(), "agup-gitexclude-"));
    try {
      mkdirSync(join(base, ".git", "info"), { recursive: true });
      writeFileSync(join(base, ".git", "info", "exclude"), "");

      const changed = ensureGitExclude(base, "agup-*");

      expect(changed).toBe(true);
      expect(readFileSync(join(base, ".git", "info", "exclude"), "utf8")).toContain("agup-*");
    } finally {
      rmSync(base, { recursive: true });
    }
  });

  it("is idempotent — does not duplicate pattern when already present", () => {
    const base = mkdtempSync(join(tmpdir(), "agup-gitexclude-"));
    try {
      mkdirSync(join(base, ".git", "info"), { recursive: true });
      writeFileSync(join(base, ".git", "info", "exclude"), "agup-*\n");

      const changed = ensureGitExclude(base, "agup-*");

      expect(changed).toBe(false);
      const content = readFileSync(join(base, ".git", "info", "exclude"), "utf8");
      expect(content.split("agup-*").length - 1).toBe(1);
    } finally {
      rmSync(base, { recursive: true });
    }
  });

  it("creates .git/info/exclude if it does not exist", () => {
    const base = mkdtempSync(join(tmpdir(), "agup-gitexclude-"));
    try {
      mkdirSync(join(base, ".git", "info"), { recursive: true });

      const changed = ensureGitExclude(base, "agup-*");

      expect(changed).toBe(true);
      expect(readFileSync(join(base, ".git", "info", "exclude"), "utf8")).toContain("agup-*");
    } finally {
      rmSync(base, { recursive: true });
    }
  });
});
