import { describe, it, expect } from "bun:test";
import {
  composeInstructions,
  SENTINEL,
  BLOCK_BEGIN,
  BLOCK_END,
} from "../../src/lib/compose";
import type { RuleInput } from "../../src/lib/compose";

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
    const result = composeInstructions(
      "base",
      "/path/base.md",
      null,
      [],
      "reference",
    );
    expect(result.split("\n")[0]).toBe("<!-- agup:composed -->");
  });

  it("no markdown heading sentinel in output", () => {
    const result = composeInstructions(
      "base",
      "/path/base.md",
      null,
      [],
      "reference",
    );
    expect(result).not.toContain("# agup:");
  });

  it("provenance comment appears before base content", () => {
    const result = composeInstructions(
      "base content",
      "/path/base.md",
      null,
      [],
      "reference",
    );
    const lines = result.split("\n");
    const provIdx = lines.findIndex(
      (l) => l === "<!-- agup:provenance /path/base.md -->",
    );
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
      "reference",
    );
    const lines = result.split("\n");
    const provIdx = lines.findIndex(
      (l) => l === "<!-- agup:provenance /path/ext.md -->",
    );
    const contentIdx = lines.findIndex((l) => l === "ext content");
    expect(provIdx).toBeGreaterThan(-1);
    expect(provIdx).toBeLessThan(contentIdx);
  });

  it("base content present in output", () => {
    const result = composeInstructions(
      "base content",
      "/path/base.md",
      null,
      [],
      "reference",
    );
    expect(result).toContain("base content");
  });

  it("extension content present when provided", () => {
    const result = composeInstructions(
      "base",
      "/path/base.md",
      { content: "ext content", path: "/path/ext.md" },
      [],
      "reference",
    );
    expect(result).toContain("ext content");
  });

  it("extension absent from output when null", () => {
    const result = composeInstructions(
      "base",
      "/path/base.md",
      null,
      [],
      "reference",
    );
    expect(result).not.toContain("ext content");
  });

  it("reference strategy: rule emitted as @/absolute/path", () => {
    const rule: RuleInput = {
      meta: { name: "style", description: "Style", globs: [], agents: [] },
      body: "# style body",
      absolutePath: "/a/rule.md",
    };
    const result = composeInstructions(
      "base",
      "/path/base.md",
      null,
      [rule],
      "reference",
    );
    expect(result).toContain("@/a/rule.md");
  });

  it("reference strategy: multiple rules emitted as @/path each", () => {
    const rules: RuleInput[] = [
      {
        meta: { name: "a", description: "", globs: [], agents: [] },
        body: "",
        absolutePath: "/a/rule.md",
      },
      {
        meta: { name: "b", description: "", globs: [], agents: [] },
        body: "",
        absolutePath: "/b/rule.md",
      },
    ];
    const result = composeInstructions(
      "base",
      "/path/base.md",
      null,
      rules,
      "reference",
    );
    expect(result).toContain("@/a/rule.md");
    expect(result).toContain("@/b/rule.md");
  });

  it("reference strategy: no inline block fences in output", () => {
    const rule: RuleInput = {
      meta: { name: "style", description: "Style", globs: [], agents: [] },
      body: "# style body",
      absolutePath: "/a/rule.md",
    };
    const result = composeInstructions(
      "base",
      "/path/base.md",
      null,
      [rule],
      "reference",
    );
    expect(result).not.toContain("agup:block-begin");
  });

  it("inline strategy: block-begin and block-end present", () => {
    const rule: RuleInput = {
      meta: {
        name: "testing",
        description: "Testing conventions",
        globs: [],
        agents: [],
      },
      body: "# rule body",
      absolutePath: "/a/rule.md",
    };
    const result = composeInstructions(
      "base",
      "/path/base.md",
      null,
      [rule],
      "inline",
    );
    expect(result).toContain("<!-- agup:block-begin testing -->");
    expect(result).toContain("<!-- agup:block-end testing -->");
  });

  it("inline strategy: heading uses name", () => {
    const rule: RuleInput = {
      meta: {
        name: "testing",
        description: "Testing conventions",
        globs: [],
        agents: [],
      },
      body: "# rule body",
      absolutePath: "/a/rule.md",
    };
    const result = composeInstructions(
      "base",
      "/path/base.md",
      null,
      [rule],
      "inline",
    );
    expect(result).toContain("### Testing");
  });

  it("inline strategy with globs: applies-to line present", () => {
    const rule: RuleInput = {
      meta: {
        name: "testing",
        description: "desc",
        globs: ["**/*.test.ts", "**/*.spec.ts"],
        agents: [],
      },
      body: "rule body",
      absolutePath: "/a/rule.md",
    };
    const result = composeInstructions(
      "base",
      "/path/base.md",
      null,
      [rule],
      "inline",
    );
    expect(result).toContain("> Applies to: **/*.test.ts, **/*.spec.ts");
  });

  it("inline strategy no globs: no applies-to line", () => {
    const rule: RuleInput = {
      meta: { name: "testing", description: "desc", globs: [], agents: [] },
      body: "rule body",
      absolutePath: "/a/rule.md",
    };
    const result = composeInstructions(
      "base",
      "/path/base.md",
      null,
      [rule],
      "inline",
    );
    expect(result).not.toContain("> Applies to:");
  });

  it("inline strategy: body content present inside block", () => {
    const rule: RuleInput = {
      meta: { name: "testing", description: "desc", globs: [], agents: [] },
      body: "concise rule body",
      absolutePath: "/a/rule.md",
    };
    const result = composeInstructions(
      "base",
      "/path/base.md",
      null,
      [rule],
      "inline",
    );
    expect(result).toContain("concise rule body");
  });

  it("inline strategy: no @/path references in output", () => {
    const rule: RuleInput = {
      meta: { name: "testing", description: "desc", globs: [], agents: [] },
      body: "rule body",
      absolutePath: "/a/rule.md",
    };
    const result = composeInstructions(
      "base",
      "/path/base.md",
      null,
      [rule],
      "inline",
    );
    expect(result).not.toContain("@/a/rule.md");
  });

  it("output is deterministic", () => {
    const rule: RuleInput = {
      meta: { name: "r", description: "", globs: [], agents: [] },
      body: "body",
      absolutePath: "/rule.md",
    };
    const a = composeInstructions(
      "base",
      "/p/base.md",
      { content: "ext", path: "/p/ext.md" },
      [rule],
      "reference",
    );
    const b = composeInstructions(
      "base",
      "/p/base.md",
      { content: "ext", path: "/p/ext.md" },
      [rule],
      "reference",
    );
    expect(a).toBe(b);
  });

  it("empty base + null extension + no rules → only sentinel and base provenance", () => {
    const result = composeInstructions(
      "",
      "/path/base.md",
      null,
      [],
      "reference",
    );
    expect(result).toContain("<!-- agup:composed -->");
    expect(result).toContain("<!-- agup:provenance /path/base.md -->");
    expect(result).not.toContain("# agup:");
  });
});
