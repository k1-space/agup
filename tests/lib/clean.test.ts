import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { isOwnedFile } from "../../src/lib/clean";

describe("isOwnedFile", () => {
  it("returns true for file whose first line is the HTML comment sentinel", () => {
    const dir = mkdtempSync(join(tmpdir(), "agup-clean-"));
    try {
      const file = join(dir, "CLAUDE.md");
      writeFileSync(file, "<!-- agup:composed -->\nsome content\n");
      expect(isOwnedFile(file)).toBe(true);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it("returns false for unowned file", () => {
    const dir = mkdtempSync(join(tmpdir(), "agup-clean-"));
    try {
      const file = join(dir, "CLAUDE.md");
      writeFileSync(file, "# My own instructions\n");
      expect(isOwnedFile(file)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it("returns false for nonexistent file", () => {
    expect(isOwnedFile("/nonexistent/path/CLAUDE.md")).toBe(false);
  });
});
