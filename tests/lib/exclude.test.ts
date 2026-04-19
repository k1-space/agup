import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, mkdirSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import {
  appendExcludeBlock,
  removeExcludeBlock,
  hasExcludeBlock,
  ExcludeFormatError,
} from "../../src/lib/exclude";

function useTmpDir() {
  const dir = mkdtempSync(join(tmpdir(), "agup-excl-"));
  return {
    dir,
    [Symbol.dispose]() {
      rmSync(dir, { recursive: true });
    },
  };
}

function makeExcludeFile(dir: string, content = ""): string {
  const gitDir = join(dir, ".git", "info");
  mkdirSync(gitDir, { recursive: true });
  const p = join(gitDir, "exclude");
  writeFileSync(p, content);
  return p;
}

describe("appendExcludeBlock", () => {
  it("appends block when file empty", () => {
    using tmp = useTmpDir();
    const p = makeExcludeFile(tmp.dir);
    appendExcludeBlock(p, "my-slug", ["CLAUDE.local.md", ".claude/settings.local.json"]);
    const content = readFileSync(p, "utf8");
    expect(content).toContain("# agup begin my-slug");
    expect(content).toContain("CLAUDE.local.md");
    expect(content).toContain(".claude/settings.local.json");
    expect(content).toContain("# agup end my-slug");
  });

  it("is idempotent — does not duplicate block on re-run", () => {
    using tmp = useTmpDir();
    const p = makeExcludeFile(tmp.dir);
    appendExcludeBlock(p, "my-slug", ["CLAUDE.local.md"]);
    appendExcludeBlock(p, "my-slug", ["CLAUDE.local.md"]);
    const content = readFileSync(p, "utf8");
    const count = content.split("# agup begin my-slug").length - 1;
    expect(count).toBe(1);
  });

  it("preserves existing non-agup content", () => {
    using tmp = useTmpDir();
    const p = makeExcludeFile(tmp.dir, "# existing\n*.log\n");
    appendExcludeBlock(p, "my-slug", ["CLAUDE.local.md"]);
    const content = readFileSync(p, "utf8");
    expect(content).toContain("# existing");
    expect(content).toContain("*.log");
  });
});

describe("removeExcludeBlock", () => {
  it("removes agup block and leaves rest intact", () => {
    using tmp = useTmpDir();
    const p = makeExcludeFile(tmp.dir, "# existing\n*.log\n");
    appendExcludeBlock(p, "my-slug", ["CLAUDE.local.md"]);
    removeExcludeBlock(p, "my-slug");
    const content = readFileSync(p, "utf8");
    expect(content).not.toContain("# agup begin my-slug");
    expect(content).toContain("# existing");
  });

  it("no-op when block absent", () => {
    using tmp = useTmpDir();
    const p = makeExcludeFile(tmp.dir, "# existing\n");
    removeExcludeBlock(p, "my-slug");
    expect(readFileSync(p, "utf8")).toBe("# existing\n");
  });

  it("throws ExcludeFormatError when begin marker present but end marker missing", () => {
    using tmp = useTmpDir();
    const p = makeExcludeFile(tmp.dir, "# agup begin my-slug\nCLAUDE.local.md\n");
    expect(() => removeExcludeBlock(p, "my-slug")).toThrow(ExcludeFormatError);
  });
});

describe("hasExcludeBlock", () => {
  it("returns true when block present", () => {
    using tmp = useTmpDir();
    const p = makeExcludeFile(tmp.dir);
    appendExcludeBlock(p, "my-slug", ["CLAUDE.local.md"]);
    expect(hasExcludeBlock(p, "my-slug")).toBe(true);
  });

  it("returns false when block absent", () => {
    using tmp = useTmpDir();
    const p = makeExcludeFile(tmp.dir);
    expect(hasExcludeBlock(p, "my-slug")).toBe(false);
  });
});
