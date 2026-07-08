import { describe, it, expect } from "bun:test";
import { mergeCodexConfig } from "../../src/lib/codex-config";

describe("mergeCodexConfig", () => {
  it("replaces a present managed key in place, leaving other lines byte-identical", () => {
    const existing = `model = "old"\nmodel_reasoning_effort = "low"\n`;
    const source = `model = "gpt-5.5"\n`;
    expect(mergeCodexConfig(source, existing)).toBe(
      `model = "gpt-5.5"\nmodel_reasoning_effort = "low"\n`,
    );
  });

  it("appends an absent managed key at the end of its existing table region", () => {
    const existing = `[features]\nother = true\n`;
    const source = `[features]\nmulti_agent = true\n`;
    expect(mergeCodexConfig(source, existing)).toBe(
      `[features]\nother = true\nmulti_agent = true\n`,
    );
  });

  it("appends header and key at EOF when the managed table is absent", () => {
    const existing = `model = "x"\n`;
    const source = `[features]\nmulti_agent = true\n`;
    expect(mergeCodexConfig(source, existing)).toBe(
      `model = "x"\n\n[features]\nmulti_agent = true\n`,
    );
  });

  it("preserves an inline comment on a managed key line while overwriting its value", () => {
    const existing = `model = "old"   # keep this note\n`;
    const source = `model = "gpt-5.5"\n`;
    expect(mergeCodexConfig(source, existing)).toBe(`model = "gpt-5.5"   # keep this note\n`);
  });

  it("round-trip: unknown key, comments, blanks, and array-of-tables survive; managed keys overwritten", () => {
    const existing = `# top comment
model = "stale"   # inline note

[features]
# feature comment
unknown_flag = "keep"
multi_agent = false

[[skills.config]]
path = "/x"
enabled = false
`;
    const source = `model = "gpt-5.5"\n[features]\nmulti_agent = true\n`;
    const expected = `# top comment
model = "gpt-5.5"   # inline note

[features]
# feature comment
unknown_flag = "keep"
multi_agent = true

[[skills.config]]
path = "/x"
enabled = false
`;
    expect(mergeCodexConfig(source, existing)).toBe(expected);
  });

  it("is idempotent: merging the canonical source into its own output is a no-op", () => {
    const existing = `# c\nmodel = "old"\nunmanaged = "keep"\n`;
    const source = `model = "gpt-5.5"\n`;
    const once = mergeCodexConfig(source, existing);
    expect(mergeCodexConfig(source, once)).toBe(once);
  });

  it("spans a full multi-element inline array value without truncating it mid-value", () => {
    const existing = `[sandbox_workspace_write]\nwritable_roots = ["/old"]\n`;
    const source = `[sandbox_workspace_write]\nwritable_roots = ["/a", "/b", "/c"]\n`;
    expect(mergeCodexConfig(source, existing)).toBe(
      `[sandbox_workspace_write]\nwritable_roots = ["/a", "/b", "/c"]\n`,
    );
  });

  it("spans an inline array element containing a comma inside a quoted string", () => {
    const existing = `[sandbox_workspace_write]\nwritable_roots = ["/old"]\n`;
    const source = `[sandbox_workspace_write]\nwritable_roots = ["/a, b", "/c"]\n`;
    expect(mergeCodexConfig(source, existing)).toBe(
      `[sandbox_workspace_write]\nwritable_roots = ["/a, b", "/c"]\n`,
    );
  });

  it("appends a new inline-array-valued key at EOF when its table is absent", () => {
    const existing = `model = "x"\n`;
    const source = `[sandbox_workspace_write]\nwritable_roots = ["/a", "/b"]\n`;
    expect(mergeCodexConfig(source, existing)).toBe(
      `model = "x"\n\n[sandbox_workspace_write]\nwritable_roots = ["/a", "/b"]\n`,
    );
  });

  it("is idempotent for an inline-array-valued key", () => {
    const existing = `[sandbox_workspace_write]\nwritable_roots = ["/old"]\n`;
    const source = `[sandbox_workspace_write]\nwritable_roots = ["/a", "/b", "/c"]\n`;
    const once = mergeCodexConfig(source, existing);
    expect(mergeCodexConfig(source, once)).toBe(once);
  });

  it("delivers a canonical hook block with a nested hooks sub-block into a target with no hooks", () => {
    const existing = `model = "x"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    expect(mergeCodexConfig(source, existing)).toBe(
      `model = "x"\n\n[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`,
    );
  });

  it("delivers hook blocks for multiple distinct events", () => {
    const existing = `model = "x"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "a"\n\n[[hooks.PostToolUse]]\nmatcher = "Edit"\n\n[[hooks.PostToolUse.hooks]]\ntype = "command"\ncommand = "b"\n`;
    const result = mergeCodexConfig(source, existing);
    expect(result).toContain('[[hooks.PreToolUse]]\nmatcher = "Bash"');
    expect(result).toContain('[[hooks.PostToolUse]]\nmatcher = "Edit"');
  });

  it("is idempotent: merging an unchanged hook block twice produces no duplicate", () => {
    const existing = `model = "x"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    const once = mergeCodexConfig(source, existing);
    expect(mergeCodexConfig(source, once)).toBe(once);
  });

  it("dedupes a hook block already present with its fields authored in a different order", () => {
    const existing = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ncommand = "echo hi"\ntype = "command"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    expect(mergeCodexConfig(source, existing)).toBe(existing);
  });

  it("does not dedupe a hook block whose nested entries are present but in a different sequence", () => {
    const existing = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "a"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "b"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "b"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "a"\n`;
    const result = mergeCodexConfig(source, existing);
    expect(result.match(/\[\[hooks\.PreToolUse\]\]/g)?.length).toBe(2);
  });

  it("leaves a foreign array-of-tables block untouched when delivering a hook block", () => {
    const existing = `[[skills.config]]\npath = "/x"\nenabled = false\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    const result = mergeCodexConfig(source, existing);
    expect(result).toContain('[[skills.config]]\npath = "/x"\nenabled = false');
  });

  it("keeps a hand-added hook block for the same event untouched alongside the newly delivered one", () => {
    const existing = `[[hooks.PreToolUse]]\nmatcher = "Write"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "operator-own-hook"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    const result = mergeCodexConfig(source, existing);
    expect(result).toContain('matcher = "Write"');
    expect(result).toContain('command = "operator-own-hook"');
    expect(result).toContain('matcher = "Bash"');
  });
});
