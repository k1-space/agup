import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { ensureGitExclude } from "../../src/lib/git-exclude";

function useTmpDir() {
  const dir = mkdtempSync(join(tmpdir(), "agup-gitexclude-"));
  return {
    dir,
    [Symbol.dispose]() {
      rmSync(dir, { recursive: true });
    },
  };
}

describe("ensureGitExclude", () => {
  it("appends pattern when .git/info/exclude is empty", () => {
    using tmp = useTmpDir();
    mkdirSync(join(tmp.dir, ".git", "info"), { recursive: true });
    writeFileSync(join(tmp.dir, ".git", "info", "exclude"), "");

    const changed = ensureGitExclude(tmp.dir, "agup-*");

    expect(changed).toBe(true);
    expect(readFileSync(join(tmp.dir, ".git", "info", "exclude"), "utf8")).toContain("agup-*");
  });

  it("is idempotent — does not duplicate pattern when already present", () => {
    using tmp = useTmpDir();
    mkdirSync(join(tmp.dir, ".git", "info"), { recursive: true });
    writeFileSync(join(tmp.dir, ".git", "info", "exclude"), "agup-*\n");

    const changed = ensureGitExclude(tmp.dir, "agup-*");

    expect(changed).toBe(false);
    const content = readFileSync(join(tmp.dir, ".git", "info", "exclude"), "utf8");
    expect(content.split("agup-*").length - 1).toBe(1);
  });

  it("creates .git/info/exclude if it does not exist", () => {
    using tmp = useTmpDir();
    mkdirSync(join(tmp.dir, ".git", "info"), { recursive: true });

    const changed = ensureGitExclude(tmp.dir, "agup-*");

    expect(changed).toBe(true);
    expect(readFileSync(join(tmp.dir, ".git", "info", "exclude"), "utf8")).toContain("agup-*");
  });
});
