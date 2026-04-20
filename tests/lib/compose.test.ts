import { describe, it, expect } from "bun:test";
import { composeInstructions, SENTINEL, BLOCK_BEGIN, BLOCK_END } from "../../src/lib/compose";

describe("composeInstructions", () => {
  it("sentinel constant is HTML comment", () => {
    expect(SENTINEL).toBe("<!-- agup:composed -->");
  });

  it("BLOCK_BEGIN constant exported", () => {
    expect(BLOCK_BEGIN).toBe("agup:block-begin");
  });

  it("BLOCK_END constant exported", () => {
    expect(BLOCK_END).toBe("agup:block-end");
  });

  it("first line of output is HTML comment sentinel", () => {
    const result = composeInstructions("base", "/path/base.md", null, []);
    expect(result.split("\n")[0]).toBe("<!-- agup:composed -->");
  });

  it("no markdown heading sentinel in output", () => {
    const result = composeInstructions("base", "/path/base.md", null, []);
    expect(result).not.toContain("# agup:");
  });

  it("provenance comment appears before base content", () => {
    const result = composeInstructions("base content", "/path/base.md", null, []);
    const lines = result.split("\n");
    const provIdx = lines.findIndex((l) => l === "<!-- agup:provenance /path/base.md -->");
    const contentIdx = lines.findIndex((l) => l === "base content");
    expect(provIdx).toBeGreaterThan(-1);
    expect(provIdx).toBeLessThan(contentIdx);
  });

  it("provenance comment appears before extension content when present", () => {
    const result = composeInstructions(
      "base",
      "/path/base.md",
      { content: "ext content", path: "/path/ext.md" },
      [],
    );
    const lines = result.split("\n");
    const provIdx = lines.findIndex((l) => l === "<!-- agup:provenance /path/ext.md -->");
    const contentIdx = lines.findIndex((l) => l === "ext content");
    expect(provIdx).toBeGreaterThan(-1);
    expect(provIdx).toBeLessThan(contentIdx);
  });

  it("base content present in output", () => {
    const result = composeInstructions("base content", "/path/base.md", null, []);
    expect(result).toContain("base content");
  });

  it("extension content present when provided", () => {
    const result = composeInstructions(
      "base",
      "/path/base.md",
      { content: "ext content", path: "/path/ext.md" },
      [],
    );
    expect(result).toContain("ext content");
  });

  it("extension absent from output when null", () => {
    const result = composeInstructions("base", "/path/base.md", null, []);
    expect(result).not.toContain("ext content");
  });

  it("multi-rule output contains all rule paths", () => {
    const result = composeInstructions("base", "/path/base.md", null, ["/a/rule.md", "/b/rule.md"]);
    expect(result).toContain("@/a/rule.md");
    expect(result).toContain("@/b/rule.md");
  });

  it("output is deterministic", () => {
    const a = composeInstructions("base", "/p/base.md", { content: "ext", path: "/p/ext.md" }, [
      "/rule.md",
    ]);
    const b = composeInstructions("base", "/p/base.md", { content: "ext", path: "/p/ext.md" }, [
      "/rule.md",
    ]);
    expect(a).toBe(b);
  });

  it("empty base + null extension + no rules → only sentinel and base provenance", () => {
    const result = composeInstructions("", "/path/base.md", null, []);
    expect(result).toContain("<!-- agup:composed -->");
    expect(result).toContain("<!-- agup:provenance /path/base.md -->");
    expect(result).not.toContain("# agup:");
  });
});
