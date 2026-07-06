import { describe, it, expect } from "bun:test";
import { parseRuleMeta } from "../../src/lib/rule";

describe("parseRuleMeta", () => {
  it("parses name from frontmatter", () => {
    const content = `---\nname: testing\ndescription: Testing conventions\n---\n# rule body`;
    const { meta } = parseRuleMeta(content);
    expect(meta.name).toBe("testing");
  });

  it("parses description from frontmatter", () => {
    const content = `---\nname: testing\ndescription: Testing conventions\n---\n# body`;
    const { meta } = parseRuleMeta(content);
    expect(meta.description).toBe("Testing conventions");
  });

  it("parses globs from frontmatter", () => {
    const content = `---\nname: testing\ndescription: desc\nglobs: ["**/*.test.ts", "**/*.spec.ts"]\n---\nbody`;
    const { meta } = parseRuleMeta(content);
    expect(meta.globs).toEqual(["**/*.test.ts", "**/*.spec.ts"]);
  });

  it("parses providers from frontmatter", () => {
    const content = `---\nname: testing\ndescription: desc\nproviders: [claude, codex]\n---\nbody`;
    const { meta } = parseRuleMeta(content);
    expect(meta.providers).toEqual(["claude", "codex"]);
  });

  it("returns body without frontmatter", () => {
    const content = `---\nname: testing\ndescription: desc\n---\n# rule content here`;
    const { body } = parseRuleMeta(content);
    expect(body).toBe("# rule content here");
  });

  it("no frontmatter: name = filename stem", () => {
    const { meta } = parseRuleMeta("# rule content", "my-rule");
    expect(meta.name).toBe("my-rule");
  });

  it("no frontmatter: globs = []", () => {
    const { meta } = parseRuleMeta("# rule content", "stem");
    expect(meta.globs).toEqual([]);
  });

  it("no frontmatter: providers = []", () => {
    const { meta } = parseRuleMeta("# rule content", "stem");
    expect(meta.providers).toEqual([]);
  });

  it("no frontmatter: body = full content", () => {
    const { body } = parseRuleMeta("# rule content", "stem");
    expect(body).toBe("# rule content");
  });

  it("partial frontmatter: missing globs defaults to []", () => {
    const content = `---\nname: testing\ndescription: desc\n---\nbody`;
    const { meta } = parseRuleMeta(content);
    expect(meta.globs).toEqual([]);
  });

  it("partial frontmatter: missing providers defaults to []", () => {
    const content = `---\nname: testing\ndescription: desc\n---\nbody`;
    const { meta } = parseRuleMeta(content);
    expect(meta.providers).toEqual([]);
  });
});
