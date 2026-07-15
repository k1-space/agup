import { describe, it, expect } from "bun:test";
import { mergeCodexConfig } from "../../src/lib/codex-config";

// Delivers `source` into an empty target and returns the footprint agup would
// persist, so a follow-up merge can be exercised with a realistic
// previousFootprint instead of a hand-built one (public-interface only).
function firstSync(source: string, existing: string) {
  return mergeCodexConfig(source, existing, undefined);
}

describe("mergeCodexConfig", () => {
  it("replaces a present managed key in place, leaving other lines byte-identical", () => {
    const existing = `model = "old"\nmodel_reasoning_effort = "low"\n`;
    const source = `model = "gpt-5.5"\n`;
    expect(mergeCodexConfig(source, existing, undefined).content).toBe(
      `model = "gpt-5.5"\nmodel_reasoning_effort = "low"\n`,
    );
  });

  it("appends an absent managed key at the end of its existing table region", () => {
    const existing = `[features]\nother = true\n`;
    const source = `[features]\nmulti_agent = true\n`;
    expect(mergeCodexConfig(source, existing, undefined).content).toBe(
      `[features]\nother = true\nmulti_agent = true\n`,
    );
  });

  it("appends header and key at EOF when the managed table is absent", () => {
    const existing = `model = "x"\n`;
    const source = `[features]\nmulti_agent = true\n`;
    expect(mergeCodexConfig(source, existing, undefined).content).toBe(
      `model = "x"\n\n[features]\nmulti_agent = true\n`,
    );
  });

  it("preserves an inline comment on a managed key line while overwriting its value", () => {
    const existing = `model = "old"   # keep this note\n`;
    const source = `model = "gpt-5.5"\n`;
    expect(mergeCodexConfig(source, existing, undefined).content).toBe(
      `model = "gpt-5.5"   # keep this note\n`,
    );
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
    expect(mergeCodexConfig(source, existing, undefined).content).toBe(expected);
  });

  it("is idempotent: merging the canonical source into its own output is a no-op", () => {
    const existing = `# c\nmodel = "old"\nunmanaged = "keep"\n`;
    const source = `model = "gpt-5.5"\n`;
    const once = mergeCodexConfig(source, existing, undefined).content;
    expect(mergeCodexConfig(source, once, undefined).content).toBe(once);
  });

  it("spans a full multi-element inline array value without truncating it mid-value", () => {
    const existing = `[sandbox_workspace_write]\nwritable_roots = ["/old"]\n`;
    const source = `[sandbox_workspace_write]\nwritable_roots = ["/a", "/b", "/c"]\n`;
    expect(mergeCodexConfig(source, existing, undefined).content).toBe(
      `[sandbox_workspace_write]\nwritable_roots = ["/a", "/b", "/c"]\n`,
    );
  });

  it("spans an inline array element containing a comma inside a quoted string", () => {
    const existing = `[sandbox_workspace_write]\nwritable_roots = ["/old"]\n`;
    const source = `[sandbox_workspace_write]\nwritable_roots = ["/a, b", "/c"]\n`;
    expect(mergeCodexConfig(source, existing, undefined).content).toBe(
      `[sandbox_workspace_write]\nwritable_roots = ["/a, b", "/c"]\n`,
    );
  });

  it("appends a new inline-array-valued key at EOF when its table is absent", () => {
    const existing = `model = "x"\n`;
    const source = `[sandbox_workspace_write]\nwritable_roots = ["/a", "/b"]\n`;
    expect(mergeCodexConfig(source, existing, undefined).content).toBe(
      `model = "x"\n\n[sandbox_workspace_write]\nwritable_roots = ["/a", "/b"]\n`,
    );
  });

  it("is idempotent for an inline-array-valued key", () => {
    const existing = `[sandbox_workspace_write]\nwritable_roots = ["/old"]\n`;
    const source = `[sandbox_workspace_write]\nwritable_roots = ["/a", "/b", "/c"]\n`;
    const once = mergeCodexConfig(source, existing, undefined).content;
    expect(mergeCodexConfig(source, once, undefined).content).toBe(once);
  });

  it("delivers a canonical hook block with a nested hooks sub-block into a target with no hooks", () => {
    const existing = `model = "x"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    expect(mergeCodexConfig(source, existing, undefined).content).toBe(
      `model = "x"\n\n[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`,
    );
  });

  it("delivers hook blocks for multiple distinct events", () => {
    const existing = `model = "x"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "a"\n\n[[hooks.PostToolUse]]\nmatcher = "Edit"\n\n[[hooks.PostToolUse.hooks]]\ntype = "command"\ncommand = "b"\n`;
    const result = mergeCodexConfig(source, existing, undefined).content;
    expect(result).toContain('[[hooks.PreToolUse]]\nmatcher = "Bash"');
    expect(result).toContain('[[hooks.PostToolUse]]\nmatcher = "Edit"');
  });

  it("is idempotent: merging an unchanged hook block twice produces no duplicate", () => {
    const existing = `model = "x"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    const once = mergeCodexConfig(source, existing, undefined).content;
    expect(mergeCodexConfig(source, once, undefined).content).toBe(once);
  });

  it("dedupes a hook block already present with its fields authored in a different order", () => {
    const existing = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ncommand = "echo hi"\ntype = "command"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    expect(mergeCodexConfig(source, existing, undefined).content).toBe(existing);
  });

  it("does not dedupe a hook block whose nested entries are present but in a different sequence", () => {
    const existing = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "a"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "b"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "b"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "a"\n`;
    const result = mergeCodexConfig(source, existing, undefined).content;
    expect(result.match(/\[\[hooks\.PreToolUse\]\]/g)?.length).toBe(2);
  });

  it("leaves a foreign array-of-tables block untouched when delivering a hook block", () => {
    const existing = `[[skills.config]]\npath = "/x"\nenabled = false\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    const result = mergeCodexConfig(source, existing, undefined).content;
    expect(result).toContain('[[skills.config]]\npath = "/x"\nenabled = false');
  });

  it("keeps a hand-added hook block for the same event untouched alongside the newly delivered one", () => {
    const existing = `[[hooks.PreToolUse]]\nmatcher = "Write"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "operator-own-hook"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    const result = mergeCodexConfig(source, existing, undefined).content;
    expect(result).toContain('matcher = "Write"');
    expect(result).toContain('command = "operator-own-hook"');
    expect(result).toContain('matcher = "Bash"');
  });

  it("returns a footprint of the managed scalars agup wrote in this merge", () => {
    const source = `model = "gpt-5.5"\n[features]\nmulti_agent = true\n`;
    const { footprint } = mergeCodexConfig(source, "", undefined);
    expect(footprint).toEqual({
      scalars: [
        { tablePath: "", key: "model", valueText: '"gpt-5.5"' },
        { tablePath: "features", key: "multi_agent", valueText: "true" },
      ],
      hookBlocks: [],
    });
  });

  it("drops a managed scalar the source no longer declares, once it was in the footprint", () => {
    const first = firstSync(`model = "agup"\n`, `model = "old"\nother = "user"\n`);
    const source = ``; // canonical source no longer manages `model`
    expect(mergeCodexConfig(source, first.content, first.footprint).content).toBe(
      `other = "user"\n`,
    );
  });

  it("preserves a dropped scalar whose live value the user has since changed", () => {
    const first = firstSync(`model = "agup"\n`, `model = "old"\n`);
    const userAdopted = `model = "mine"\n`; // user edited agup's written value
    const source = ``; // source no longer manages `model`
    expect(mergeCodexConfig(source, userAdopted, first.footprint).content).toBe(`model = "mine"\n`);
  });

  it("replaces an edited canonical hook block rather than appending a duplicate", () => {
    const oldSource = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "old"\n`;
    const first = firstSync(oldSource, `model = "x"\n`);
    const editedSource = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "new"\n`;
    const result = mergeCodexConfig(editedSource, first.content, first.footprint).content;
    expect(result.match(/\[\[hooks\.PreToolUse\]\]/g)?.length).toBe(1);
    expect(result).toContain('command = "new"');
    expect(result).not.toContain('command = "old"');
  });

  it("removes a canonical hook block the source no longer declares", () => {
    const oldSource = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    const first = firstSync(oldSource, `model = "x"\n`);
    const source = `model = "x"\n`; // source no longer declares the hook
    const result = mergeCodexConfig(source, first.content, first.footprint).content;
    expect(result).not.toContain("[[hooks.PreToolUse]]");
  });

  it("leaves a hand-added hook block untouched when its canonical was never in the footprint", () => {
    const handAdded = `model = "x"\n\n[[hooks.PreToolUse]]\nmatcher = "Write"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "operator-own-hook"\n`;
    // footprint records a DIFFERENT block agup once delivered; source drops it.
    const priorAgup = firstSync(
      `[[hooks.PostToolUse]]\nmatcher = "Edit"\n\n[[hooks.PostToolUse.hooks]]\ntype = "command"\ncommand = "agup"\n`,
      `model = "x"\n`,
    );
    const source = `model = "x"\n`;
    const result = mergeCodexConfig(source, handAdded, priorAgup.footprint).content;
    expect(result).toContain('command = "operator-own-hook"');
  });

  it("performs no removal when the previous footprint is absent (append-only)", () => {
    const existing = `model = "agup"\nother = "user"\n`;
    const source = ``; // `model` absent from source, but no footprint to authorize removal
    expect(mergeCodexConfig(source, existing, undefined).content).toBe(existing);
  });

  it("treats a malformed previous footprint as empty, removing nothing", () => {
    const existing = `model = "agup"\n`;
    const source = ``;
    const malformed = { scalars: "not-an-array", junk: 1 };
    expect(mergeCodexConfig(source, existing, malformed).content).toBe(existing);
  });

  it("preserves a user comment trailing a removed hook block", () => {
    const oldSource = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    const first = firstSync(oldSource, `model = "x"\n`);
    const withComment = `${first.content}\n# my personal note\n`;
    const source = `model = "x"\n`; // source drops the hook
    expect(mergeCodexConfig(source, withComment, first.footprint).content).toBe(
      `model = "x"\n\n\n# my personal note\n`,
    );
  });

  it("preserves a comment belonging to a surviving block when an earlier block is removed", () => {
    const oldSource = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "pre"\n\n[[hooks.PostToolUse]]\nmatcher = "Edit"\n\n[[hooks.PostToolUse.hooks]]\ntype = "command"\ncommand = "post"\n`;
    const first = firstSync(oldSource, `model = "x"\n`);
    const withComment = first.content.replace(
      "\n\n[[hooks.PostToolUse]]",
      "\n\n# post belongs here\n[[hooks.PostToolUse]]",
    );
    const source = `[[hooks.PostToolUse]]\nmatcher = "Edit"\n\n[[hooks.PostToolUse.hooks]]\ntype = "command"\ncommand = "post"\n`; // only PreToolUse dropped
    expect(mergeCodexConfig(source, withComment, first.footprint).content).toBe(
      `model = "x"\n\n\n# post belongs here\n[[hooks.PostToolUse]]\nmatcher = "Edit"\n\n[[hooks.PostToolUse.hooks]]\ntype = "command"\ncommand = "post"\n`,
    );
  });

  it("removes a nested-hook block with its internal blank while trailing user content survives", () => {
    const oldSource = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    const first = firstSync(oldSource, `model = "x"\n`);
    const withTail = `${first.content}\n# tail note\n[custom]\nkeep = "me"\n`;
    const source = `model = "x"\n`; // source drops the hook
    expect(mergeCodexConfig(source, withTail, first.footprint).content).toBe(
      `model = "x"\n\n\n# tail note\n[custom]\nkeep = "me"\n`,
    );
  });
});
