import { describe, it, expect } from "bun:test";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
  existsSync,
} from "fs";
import { join } from "path";
import { tmpdir } from "os";
import {
  ensureSymlink,
  writeFileIfChanged,
  RegularFileConflictError,
} from "../../src/lib/fs";

function useTmpDir() {
  const dir = mkdtempSync(join(tmpdir(), "agup-test-"));
  return {
    dir,
    [Symbol.dispose]() {
      rmSync(dir, { recursive: true });
    },
  };
}

describe("writeFileIfChanged", () => {
  it("writes when file absent", () => {
    using tmp = useTmpDir();
    const p = join(tmp.dir, "out.txt");
    expect(writeFileIfChanged(p, "hello")).toBe(true);
    expect(readFileSync(p, "utf8")).toBe("hello");
  });

  it("no-op when content identical", () => {
    using tmp = useTmpDir();
    const p = join(tmp.dir, "out.txt");
    writeFileSync(p, "hello");
    expect(writeFileIfChanged(p, "hello")).toBe(false);
  });

  it("writes when content differs", () => {
    using tmp = useTmpDir();
    const p = join(tmp.dir, "out.txt");
    writeFileSync(p, "old");
    expect(writeFileIfChanged(p, "new")).toBe(true);
    expect(readFileSync(p, "utf8")).toBe("new");
  });
});

describe("ensureSymlink", () => {
  it("creates symlink pointing to target", () => {
    using tmp = useTmpDir();
    const target = join(tmp.dir, "target.md");
    writeFileSync(target, "content");
    const link = join(tmp.dir, "link.md");
    expect(ensureSymlink(target, link)).toBe(true);
    expect(readFileSync(link, "utf8")).toBe("content");
  });

  it("no-op when symlink already correct", () => {
    using tmp = useTmpDir();
    const target = join(tmp.dir, "target.md");
    writeFileSync(target, "content");
    const link = join(tmp.dir, "link.md");
    ensureSymlink(target, link);
    expect(ensureSymlink(target, link)).toBe(false);
  });

  it("replaces stale symlink", () => {
    using tmp = useTmpDir();
    const t1 = join(tmp.dir, "t1.md");
    const t2 = join(tmp.dir, "t2.md");
    writeFileSync(t1, "one");
    writeFileSync(t2, "two");
    const link = join(tmp.dir, "link.md");
    ensureSymlink(t1, link);
    expect(ensureSymlink(t2, link)).toBe(true);
    expect(readFileSync(link, "utf8")).toBe("two");
  });

  it("creates parent dirs if missing", () => {
    using tmp = useTmpDir();
    const target = join(tmp.dir, "target.md");
    writeFileSync(target, "x");
    const link = join(tmp.dir, "sub", "dir", "link.md");
    ensureSymlink(target, link);
    expect(existsSync(link)).toBe(true);
  });

  it("preserves a pre-existing regular file without --force", () => {
    using tmp = useTmpDir();
    const target = join(tmp.dir, "target.md");
    writeFileSync(target, "content");
    const link = join(tmp.dir, "link.md");
    writeFileSync(link, "HAND-WRITTEN - must survive");
    expect(() => ensureSymlink(target, link)).toThrow(RegularFileConflictError);
    expect(readFileSync(link, "utf8")).toBe("HAND-WRITTEN - must survive");
  });

  it("replaces a pre-existing regular file with --force", () => {
    using tmp = useTmpDir();
    const target = join(tmp.dir, "target.md");
    writeFileSync(target, "content");
    const link = join(tmp.dir, "link.md");
    writeFileSync(link, "HAND-WRITTEN - overwritten");
    expect(ensureSymlink(target, link, true)).toBe(true);
    expect(readFileSync(link, "utf8")).toBe("content");
  });
});
