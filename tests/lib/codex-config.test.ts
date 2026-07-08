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
});
