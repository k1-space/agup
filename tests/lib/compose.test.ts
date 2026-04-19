import { describe, it, expect } from "bun:test";
import { composeInstructions } from "../../src/lib/compose";

const SENTINEL = "# agup: composed";

describe("composeInstructions", () => {
  it("sentinel is first line of output", () => {
    const result = composeInstructions("base", null, []);
    expect(result.split("\n")[0]).toBe(SENTINEL);
  });

  it("base content present in output", () => {
    const result = composeInstructions("base content", null, []);
    expect(result).toContain("base content");
  });

  it("extension content present when provided", () => {
    const result = composeInstructions("base", "ext content", []);
    expect(result).toContain("ext content");
  });

  it("extension absent from output when null", () => {
    const result = composeInstructions("base", null, []);
    expect(result).not.toContain("ext content");
  });

  it("multi-rule output contains all rule paths", () => {
    const result = composeInstructions("base", null, ["/a/rule.md", "/b/rule.md"]);
    expect(result).toContain("@/a/rule.md");
    expect(result).toContain("@/b/rule.md");
  });

  it("output is deterministic", () => {
    const a = composeInstructions("base", "ext", ["/rule.md"]);
    const b = composeInstructions("base", "ext", ["/rule.md"]);
    expect(a).toBe(b);
  });

  it("empty base + null extension + no rules → only sentinel line", () => {
    const result = composeInstructions("", null, []);
    expect(result.trim()).toBe(SENTINEL);
  });
});
