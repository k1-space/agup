import { describe, it, expect } from "bun:test";
import {
  applyCodexConfigPlan,
  CodexConfigError,
  mergeCodexConfig,
  parseCodexToml,
} from "../../src/lib/codex-config";
import { ParseError } from "../../src/lib/fs";

const TS = "2026-01-01T00:00:00Z";

// Delivers `source` into an empty target and returns the footprint agup would
// persist, so a follow-up merge can be exercised with a realistic
// previousFootprint instead of a hand-built one (public-interface only).
function firstSync(source: string, existing: string) {
  return mergeCodexConfig(source, existing, undefined, TS);
}

describe("mergeCodexConfig", () => {
  it("replaces a present managed key in place, leaving other lines byte-identical", () => {
    const existing = `model = "old"\nmodel_reasoning_effort = "low"\n`;
    const source = `model = "gpt-5.5"\n`;
    expect(mergeCodexConfig(source, existing, undefined, TS).content).toBe(
      `# agup:managed ${TS}\nmodel = "gpt-5.5"\nmodel_reasoning_effort = "low"\n`,
    );
  });

  it("appends an absent managed key at the end of its existing table region", () => {
    const existing = `[features]\nother = true\n`;
    const source = `[features]\nmulti_agent = true\n`;
    expect(mergeCodexConfig(source, existing, undefined, TS).content).toBe(
      `[features]\nother = true\n# agup:managed ${TS}\nmulti_agent = true\n`,
    );
  });

  it("appends header and key at EOF when the managed table is absent", () => {
    const existing = `model = "x"\n`;
    const source = `[features]\nmulti_agent = true\n`;
    expect(mergeCodexConfig(source, existing, undefined, TS).content).toBe(
      `model = "x"\n\n[features]\n# agup:managed ${TS}\nmulti_agent = true\n`,
    );
  });

  it("preserves an inline comment on a managed key line while overwriting its value", () => {
    const existing = `model = "old"   # keep this note\n`;
    const source = `model = "gpt-5.5"\n`;
    expect(mergeCodexConfig(source, existing, undefined, TS).content).toBe(
      `# agup:managed ${TS}\nmodel = "gpt-5.5"   # keep this note\n`,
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
# agup:managed ${TS}
model = "gpt-5.5"   # inline note

[features]
# feature comment
unknown_flag = "keep"
# agup:managed ${TS}
multi_agent = true

[[skills.config]]
path = "/x"
enabled = false
`;
    expect(mergeCodexConfig(source, existing, undefined, TS).content).toBe(
      expected,
    );
  });

  it("is idempotent: merging the canonical source into its own output is a no-op", () => {
    const existing = `# c\nmodel = "old"\nunmanaged = "keep"\n`;
    const source = `model = "gpt-5.5"\n`;
    const once = mergeCodexConfig(source, existing, undefined, TS).content;
    expect(mergeCodexConfig(source, once, undefined, TS).content).toBe(once);
  });

  it("spans a full multi-element inline array value without truncating it mid-value", () => {
    const existing = `[sandbox_workspace_write]\nwritable_roots = ["/old"]\n`;
    const source = `[sandbox_workspace_write]\nwritable_roots = ["/a", "/b", "/c"]\n`;
    expect(mergeCodexConfig(source, existing, undefined, TS).content).toBe(
      `[sandbox_workspace_write]\n# agup:managed ${TS}\nwritable_roots = ["/a", "/b", "/c"]\n`,
    );
  });

  it("spans an inline array element containing a comma inside a quoted string", () => {
    const existing = `[sandbox_workspace_write]\nwritable_roots = ["/old"]\n`;
    const source = `[sandbox_workspace_write]\nwritable_roots = ["/a, b", "/c"]\n`;
    expect(mergeCodexConfig(source, existing, undefined, TS).content).toBe(
      `[sandbox_workspace_write]\n# agup:managed ${TS}\nwritable_roots = ["/a, b", "/c"]\n`,
    );
  });

  it("appends a new inline-array-valued key at EOF when its table is absent", () => {
    const existing = `model = "x"\n`;
    const source = `[sandbox_workspace_write]\nwritable_roots = ["/a", "/b"]\n`;
    expect(mergeCodexConfig(source, existing, undefined, TS).content).toBe(
      `model = "x"\n\n[sandbox_workspace_write]\n# agup:managed ${TS}\nwritable_roots = ["/a", "/b"]\n`,
    );
  });

  it("is idempotent for an inline-array-valued key", () => {
    const existing = `[sandbox_workspace_write]\nwritable_roots = ["/old"]\n`;
    const source = `[sandbox_workspace_write]\nwritable_roots = ["/a", "/b", "/c"]\n`;
    const once = mergeCodexConfig(source, existing, undefined, TS).content;
    expect(mergeCodexConfig(source, once, undefined, TS).content).toBe(once);
  });

  it("delivers a canonical hook block with a nested hooks sub-block into a target with no hooks", () => {
    const existing = `model = "x"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    expect(mergeCodexConfig(source, existing, undefined, TS).content).toBe(
      `model = "x"\n\n# agup:block-begin hooks.PreToolUse ${TS}\n[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n# agup:block-end hooks.PreToolUse\n`,
    );
  });

  it("delivers hook blocks for multiple distinct events", () => {
    const existing = `model = "x"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "a"\n\n[[hooks.PostToolUse]]\nmatcher = "Edit"\n\n[[hooks.PostToolUse.hooks]]\ntype = "command"\ncommand = "b"\n`;
    const result = mergeCodexConfig(source, existing, undefined, TS).content;
    expect(result).toContain('[[hooks.PreToolUse]]\nmatcher = "Bash"');
    expect(result).toContain('[[hooks.PostToolUse]]\nmatcher = "Edit"');
  });

  it("is idempotent: merging an unchanged hook block twice produces no duplicate", () => {
    const existing = `model = "x"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    const once = mergeCodexConfig(source, existing, undefined, TS).content;
    expect(mergeCodexConfig(source, once, undefined, TS).content).toBe(once);
  });

  it("dedupes a hook block already present with its fields authored in a different order", () => {
    const existing = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ncommand = "echo hi"\ntype = "command"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    expect(mergeCodexConfig(source, existing, undefined, TS).content).toBe(
      existing,
    );
  });

  it("does not dedupe a hook block whose nested entries are present but in a different sequence", () => {
    const existing = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "a"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "b"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "b"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "a"\n`;
    const result = mergeCodexConfig(source, existing, undefined, TS).content;
    expect(result.match(/\[\[hooks\.PreToolUse\]\]/g)?.length).toBe(2);
  });

  it("leaves a foreign array-of-tables block untouched when delivering a hook block", () => {
    const existing = `[[skills.config]]\npath = "/x"\nenabled = false\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    const result = mergeCodexConfig(source, existing, undefined, TS).content;
    expect(result).toContain('[[skills.config]]\npath = "/x"\nenabled = false');
  });

  it("keeps a hand-added hook block for the same event untouched alongside the newly delivered one", () => {
    const existing = `[[hooks.PreToolUse]]\nmatcher = "Write"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "operator-own-hook"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    const result = mergeCodexConfig(source, existing, undefined, TS).content;
    expect(result).toContain('matcher = "Write"');
    expect(result).toContain('command = "operator-own-hook"');
    expect(result).toContain('matcher = "Bash"');
  });

  it("returns a footprint of the managed scalars agup wrote in this merge", () => {
    const source = `model = "gpt-5.5"\n[features]\nmulti_agent = true\n`;
    const { footprint } = mergeCodexConfig(source, "", undefined, TS);
    expect(footprint).toEqual({
      scalars: [
        { tablePath: "", key: "model", valueText: '"gpt-5.5"' },
        { tablePath: "features", key: "multi_agent", valueText: "true" },
      ],
      hookBlocks: [],
    });
  });

  it("drops a managed scalar the source no longer declares, once it was in the footprint", () => {
    const first = firstSync(
      `model = "agup"\n`,
      `model = "old"\nother = "user"\n`,
    );
    const source = ``; // canonical source no longer manages `model`
    expect(
      mergeCodexConfig(source, first.content, first.footprint, TS).content,
    ).toBe(`other = "user"\n`);
  });

  it("preserves a dropped scalar whose live value the user has since changed", () => {
    const first = firstSync(`model = "agup"\n`, `model = "old"\n`);
    const userAdopted = `model = "mine"\n`; // user edited agup's written value
    const source = ``; // source no longer manages `model`
    expect(
      mergeCodexConfig(source, userAdopted, first.footprint, TS).content,
    ).toBe(`model = "mine"\n`);
  });

  it("replaces an edited canonical hook block rather than appending a duplicate", () => {
    const oldSource = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "old"\n`;
    const first = firstSync(oldSource, `model = "x"\n`);
    const editedSource = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "new"\n`;
    const result = mergeCodexConfig(
      editedSource,
      first.content,
      first.footprint,
      TS,
    ).content;
    expect(result.match(/\[\[hooks\.PreToolUse\]\]/g)?.length).toBe(1);
    expect(result).toContain('command = "new"');
    expect(result).not.toContain('command = "old"');
  });

  it("removes a canonical hook block the source no longer declares", () => {
    const oldSource = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    const first = firstSync(oldSource, `model = "x"\n`);
    const source = `model = "x"\n`; // source no longer declares the hook
    const result = mergeCodexConfig(
      source,
      first.content,
      first.footprint,
      TS,
    ).content;
    expect(result).not.toContain("[[hooks.PreToolUse]]");
  });

  it("removes only the marked block when an identical unmarked hand-added block sits alongside it", () => {
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;
    const first = firstSync(source, "");
    const withHandAdded = `${first.content}\n\n[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;
    const result = mergeCodexConfig(
      ``,
      withHandAdded,
      first.footprint,
      TS,
    ).content;
    expect(result.match(/\[\[hooks\.PreToolUse\]\]/g)?.length).toBe(1);
    expect(result).not.toContain("agup:block-begin");
  });

  it("leaves a matching pre-existing unmarked hook block byte-identical", () => {
    const existing = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;
    const result = mergeCodexConfig(source, existing, undefined, TS).content;
    expect(result).toBe(existing);
  });

  it("keeps a pre-existing unmarked hook block after the source drops it", () => {
    const existing = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;
    const first = mergeCodexConfig(source, existing, undefined, TS);
    const result = mergeCodexConfig(
      ``,
      first.content,
      first.footprint,
      TS,
    ).content;
    expect(result).toBe(existing);
  });

  it("removes an orphaned closing annotation left behind by a user comment before it", () => {
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;
    const first = firstSync(source, "");
    const withComment = first.content.replace(
      "# agup:block-end hooks.PreToolUse",
      "# keep me\n# agup:block-end hooks.PreToolUse",
    );
    const result = mergeCodexConfig(
      ``,
      withComment,
      first.footprint,
      TS,
    ).content;
    expect(result).toBe("# keep me");
  });

  it("removes a marked hook while preserving a user comment after its opening annotation", () => {
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;
    const first = firstSync(source, "");
    const withComment = first.content.replace(
      "[[hooks.PreToolUse]]",
      "# keep me\n[[hooks.PreToolUse]]",
    );
    const result = mergeCodexConfig(
      ``,
      withComment,
      first.footprint,
      TS,
    ).content;
    expect(result).toBe("# keep me");
  });

  it("leaves a hand-added hook block untouched when its canonical was never in the footprint", () => {
    const handAdded = `model = "x"\n\n[[hooks.PreToolUse]]\nmatcher = "Write"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "operator-own-hook"\n`;
    // footprint records a DIFFERENT block agup once delivered; source drops it.
    const priorAgup = firstSync(
      `[[hooks.PostToolUse]]\nmatcher = "Edit"\n\n[[hooks.PostToolUse.hooks]]\ntype = "command"\ncommand = "agup"\n`,
      `model = "x"\n`,
    );
    const source = `model = "x"\n`;
    const result = mergeCodexConfig(
      source,
      handAdded,
      priorAgup.footprint,
      TS,
    ).content;
    expect(result).toContain('command = "operator-own-hook"');
  });

  it("performs no removal when the previous footprint is absent (append-only)", () => {
    const existing = `model = "agup"\nother = "user"\n`;
    const source = ``; // `model` absent from source, but no footprint to authorize removal
    expect(mergeCodexConfig(source, existing, undefined, TS).content).toBe(
      existing,
    );
  });

  it("treats a malformed previous footprint as empty, removing nothing", () => {
    const existing = `model = "agup"\n`;
    const source = ``;
    const malformed = { scalars: "not-an-array", junk: 1 };
    expect(mergeCodexConfig(source, existing, malformed, TS).content).toBe(
      existing,
    );
  });

  it("preserves a user comment trailing a removed hook block", () => {
    const oldSource = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    const first = firstSync(oldSource, `model = "x"\n`);
    const withComment = `${first.content}\n# my personal note\n`;
    const source = `model = "x"\n`; // source drops the hook, but still manages `model`
    expect(
      mergeCodexConfig(source, withComment, first.footprint, TS).content,
    ).toBe(`# agup:managed ${TS}\nmodel = "x"\n\n\n# my personal note\n`);
  });

  it("preserves a comment belonging to a surviving block when an earlier block is removed", () => {
    const oldSource = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "pre"\n\n[[hooks.PostToolUse]]\nmatcher = "Edit"\n\n[[hooks.PostToolUse.hooks]]\ntype = "command"\ncommand = "post"\n`;
    const first = firstSync(oldSource, `model = "x"\n`);
    const withComment = first.content.replace(
      `\n\n# agup:block-begin hooks.PostToolUse ${TS}`,
      `\n\n# post belongs here\n# agup:block-begin hooks.PostToolUse ${TS}`,
    );
    const source = `[[hooks.PostToolUse]]\nmatcher = "Edit"\n\n[[hooks.PostToolUse.hooks]]\ntype = "command"\ncommand = "post"\n`; // only PreToolUse dropped
    expect(
      mergeCodexConfig(source, withComment, first.footprint, TS).content,
    ).toBe(
      `model = "x"\n\n\n# post belongs here\n# agup:block-begin hooks.PostToolUse ${TS}\n[[hooks.PostToolUse]]\nmatcher = "Edit"\n\n[[hooks.PostToolUse.hooks]]\ntype = "command"\ncommand = "post"\n# agup:block-end hooks.PostToolUse\n`,
    );
  });

  it("removes a nested-hook block with its internal blank while trailing user content survives", () => {
    const oldSource = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;
    const first = firstSync(oldSource, `model = "x"\n`);
    const withTail = `${first.content}\n# tail note\n[custom]\nkeep = "me"\n`;
    const source = `model = "x"\n`; // source drops the hook, but still manages `model`
    expect(
      mergeCodexConfig(source, withTail, first.footprint, TS).content,
    ).toBe(
      `# agup:managed ${TS}\nmodel = "x"\n\n\n# tail note\n[custom]\nkeep = "me"\n`,
    );
  });

  it("tags a newly appended scalar with an agup:managed comment carrying the ISO timestamp", () => {
    const source = `model = "gpt-5.5"\n`;
    expect(
      mergeCodexConfig(source, "", undefined, "2026-08-18T14:32:00Z").content,
    ).toBe(`# agup:managed 2026-08-18T14:32:00Z\nmodel = "gpt-5.5"`);
  });

  it("refreshes the timestamp on a key already tagged from a prior sync, leaving the value line untouched", () => {
    const first = mergeCodexConfig(
      `model = "old"\n`,
      "",
      undefined,
      "2026-08-01T09:00:00Z",
    );
    const second = mergeCodexConfig(
      `model = "new"\n`,
      first.content,
      first.footprint,
      "2026-08-18T14:32:00Z",
    );
    expect(second.content).toBe(
      `# agup:managed 2026-08-18T14:32:00Z\nmodel = "new"`,
    );
  });

  it("is idempotent on a later timestamp: unchanged values keep their original marker", () => {
    const source = `model = "gpt-5.5"\n[features]\nmulti_agent = true\n`;
    const first = mergeCodexConfig(
      source,
      "",
      undefined,
      "2026-08-18T14:32:00Z",
    );
    const second = mergeCodexConfig(
      source,
      first.content,
      first.footprint,
      "2026-08-19T09:00:00Z",
    );
    expect(second.content).toBe(first.content);
  });

  it("removes a dropped scalar's marker comment along with its key", () => {
    const first = mergeCodexConfig(
      `model = "agup"\n`,
      `other = "user"\n`,
      undefined,
      "2026-08-18T14:32:00Z",
    );
    const result = mergeCodexConfig(
      ``,
      first.content,
      first.footprint,
      "2026-08-19T09:00:00Z",
    ).content;
    expect(result).toBe(`other = "user"\n`);
  });

  it("wraps a newly appended hook block in begin/end markers carrying the ISO timestamp", () => {
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;
    expect(
      mergeCodexConfig(source, "", undefined, "2026-08-18T14:32:00Z").content,
    ).toBe(
      `# agup:block-begin hooks.PreToolUse 2026-08-18T14:32:00Z\n[[hooks.PreToolUse]]\nmatcher = "Bash"\n# agup:block-end hooks.PreToolUse`,
    );
  });

  it("removes a dropped hook block's begin/end markers along with the block", () => {
    const first = mergeCodexConfig(
      `[[hooks.PreToolUse]]\nmatcher = "Bash"\n`,
      "",
      undefined,
      "2026-08-18T14:32:00Z",
    );
    const result = mergeCodexConfig(
      "",
      first.content,
      first.footprint,
      "2026-08-19T09:00:00Z",
    ).content;
    expect(result).toBe("");
  });

  it("marks scalars, mcp_servers table fields, and a hook block together, while leaving user content untouched", () => {
    const existing = `# my own notes
model = "gpt-5-mini"   # I like this one

[features]
web_search = true

[[skills.config]]
path = "/x"
enabled = false
`;
    const source = `model = "gpt-5.5"

[features]
multi_agent = true

[mcp_servers.shortcut]
command = "npx"
args = ["-y", "@shortcut/mcp"]

[[hooks.PreToolUse]]
matcher = "Bash"

[[hooks.PreToolUse.hooks]]
type = "command"
command = "agup-guard"
`;

    expect(
      mergeCodexConfig(source, existing, undefined, "2026-08-18T09:14:00Z")
        .content,
    ).toBe(`# my own notes
# agup:managed 2026-08-18T09:14:00Z
model = "gpt-5.5"   # I like this one

[features]
web_search = true
# agup:managed 2026-08-18T09:14:00Z
multi_agent = true

[[skills.config]]
path = "/x"
enabled = false

[mcp_servers.shortcut]
# agup:managed 2026-08-18T09:14:00Z
command = "npx"
# agup:managed 2026-08-18T09:14:00Z
args = ["-y", "@shortcut/mcp"]

# agup:block-begin hooks.PreToolUse 2026-08-18T09:14:00Z
[[hooks.PreToolUse]]
matcher = "Bash"

[[hooks.PreToolUse.hooks]]
type = "command"
command = "agup-guard"
# agup:block-end hooks.PreToolUse
`);
  });

  it("rejects unsupported [[array.of.tables]] constructs in the canonical source", () => {
    const source = `[[skills.config]]\npath = "/x"\n`;

    expect(() => mergeCodexConfig(source, "", undefined, TS)).toThrow(
      CodexConfigError,
    );
  });
});

describe("parseCodexToml", () => {
  it("strips [[hooks.<Event>]] arrays while keeping [hooks.state.*] tables", () => {
    const toml = `model = "gpt-5.5"

[hooks.state.demo]
enabled = true

[[hooks.PreToolUse]]
matcher = "Bash"
`;

    expect(parseCodexToml(toml, "/tmp/config.toml")).toEqual({
      model: "gpt-5.5",
      hooks: { state: { demo: { enabled: true } } },
    });
  });

  it("omits hooks when stripping [[hooks.<Event>]] leaves it empty", () => {
    const toml = `model = "gpt-5.5"\n\n[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;

    expect(parseCodexToml(toml, "/tmp/config.toml")).toEqual({
      model: "gpt-5.5",
    });
  });

  it("normalizes TOML timestamps to strings instead of empty objects", () => {
    const toml = `updated_at = 2026-01-02T03:04:05Z\nbirthday = 2026-01-02\n`;

    const parsed = parseCodexToml(toml, "/tmp/config.toml");

    expect(typeof parsed.updated_at).toBe("string");
    expect(typeof parsed.birthday).toBe("string");
  });

  it("throws a sanitized ParseError without leaking file contents or secrets", () => {
    const bad = `secret = "TOP_SECRET_VALUE"\n[broken`;

    let caught: unknown;
    try {
      parseCodexToml(bad, "/tmp/config.toml");
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ParseError);
    const message = caught instanceof Error ? caught.message : "";
    expect(message).toContain("/tmp/config.toml");
    expect(message).not.toContain("TOP_SECRET_VALUE");
    expect(message).not.toContain("[broken");
  });
});

describe("applyCodexConfigPlan", () => {
  it("updates quoted keys and quoted table segments with trailing comments", () => {
    const existing = `[permissions.guarded.filesystem.":workspace_roots"] # workspace
"**/.env" = "read"
"." = "write"
':minimal' = "read"
`;

    const { content } = applyCodexConfigPlan({
      sourceText: "",
      existingText: existing,
      settingsToWrite: {
        permissions: {
          guarded: {
            filesystem: {
              ":workspace_roots": {
                "**/.env": "none",
                ".": "write",
                ":minimal": "none",
              },
            },
          },
        },
      },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content)
      .toBe(`[permissions.guarded.filesystem.":workspace_roots"] # workspace
# agup:managed ${TS}
"**/.env" = "none"
"." = "write"
# agup:managed ${TS}
':minimal' = "none"
`);
  });

  it("matches existing table headers by canonical path across basic and literal quotes", () => {
    const existing = `[a.'b']\nx = 1\n`;

    const { content } = applyCodexConfigPlan({
      sourceText: "",
      existingText: existing,
      settingsToWrite: { a: { b: { x: 1, y: 2 } } },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toBe(`[a.'b']\nx = 1\n# agup:managed ${TS}\ny = 2\n`);
  });

  it("updates dotted keys in place and inserts siblings without conflicting table headers", () => {
    const existing = `features.network_proxy = false\n`;

    const { content } = applyCodexConfigPlan({
      sourceText: "",
      existingText: existing,
      settingsToWrite: {
        features: { network_proxy: true, js_repl: true },
      },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toBe(
      `# agup:managed ${TS}\nfeatures.network_proxy = true\n# agup:managed ${TS}\nfeatures.js_repl = true\n`,
    );
  });

  it("inserts a key into an intermediate table created by a deeper dotted key without redefining the table", () => {
    const existing = `a.b.c = 1\n`;

    const { content } = applyCodexConfigPlan({
      sourceText: "",
      existingText: existing,
      settingsToWrite: { a: { b: { c: 1 }, d: 2 } },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toBe(`a.b.c = 1\n# agup:managed ${TS}\na.d = 2\n`);
  });

  it("replaces and removes multi-line arrays while leaving untouched multi-line arrays byte-identical", () => {
    const existing = `keep = [
  # comment inside array
  "a",
  "b",
]
change = [
  "old",
]
drop = [
  "gone",
]
`;

    const { content } = applyCodexConfigPlan({
      sourceText: "",
      existingText: existing,
      settingsToWrite: {
        keep: ["a", "b"],
        change: ["new"],
      },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toBe(`keep = [
  # comment inside array
  "a",
  "b",
]
# agup:managed ${TS}
change = ["new"]
`);
  });

  it("leaves untouched multi-line strings byte-identical and removes dropped ones", () => {
    const existing = `keep = """
hello
world
"""
drop = '''
bye
'''
`;

    const { content } = applyCodexConfigPlan({
      sourceText: "",
      existingText: existing,
      settingsToWrite: { keep: "hello\nworld\n" },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toBe(`keep = """
hello
world
"""
`);
  });

  it("updates an inline table in place when a child changes or is removed", () => {
    const existing = `approval_policy = { granular = { sandbox_approval = true, rules = true, extra = true } } # keep\n`;

    const { content } = applyCodexConfigPlan({
      sourceText: "",
      existingText: existing,
      settingsToWrite: {
        approval_policy: {
          granular: { sandbox_approval: true, rules: false },
        },
      },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toBe(
      `# agup:managed ${TS}\napproval_policy = { granular = { sandbox_approval = true, rules = false } } # keep\n`,
    );
  });

  it("removes a dropped inline table and its managed marker", () => {
    const existing = `# agup:managed ${TS}\napproval_policy = { granular = { rules = true } }\nmodel = "x"\n`;

    const { content } = applyCodexConfigPlan({
      sourceText: "",
      existingText: existing,
      settingsToWrite: { model: "x" },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toBe(`model = "x"\n`);
  });

  it("cleans up newly empty and pre-existing empty headers absent from settingsToWrite while keeping present empty headers", () => {
    const existing = `[permissions.extra]

[permissions.dropped]
allow = true

[user_empty]
`;

    const { content } = applyCodexConfigPlan({
      sourceText: "",
      existingText: existing,
      settingsToWrite: { user_empty: {} },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content.trim()).toBe(`[user_empty]`);
  });

  it("handles scalar-to-table and table-to-scalar shape changes", () => {
    const existing = `features = false\n[mode]\nkind = "strict"\n`;

    const { content } = applyCodexConfigPlan({
      sourceText: "",
      existingText: existing,
      settingsToWrite: {
        features: { network_proxy: true },
        mode: "relaxed",
      },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(parseCodexToml(content, "out.toml")).toEqual({
      features: { network_proxy: true },
      mode: "relaxed",
    });
  });

  it("preserves foreign [[skills.config]] entries in the target byte-identical", () => {
    const existing = `model = "old"\n\n[[skills.config]]\npath = "/x"\nenabled = false\n`;

    const { content } = applyCodexConfigPlan({
      sourceText: "",
      existingText: existing,
      settingsToWrite: {
        model: "gpt-5.5",
        skills: { config: [{ path: "/x", enabled: false }] },
      },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toBe(
      `# agup:managed ${TS}\nmodel = "gpt-5.5"\n\n[[skills.config]]\npath = "/x"\nenabled = false\n`,
    );
  });

  it("rejects orphan [[hooks.<Event>.hooks]] in source with CodexConfigError without quoting file text", () => {
    const source = `[[hooks.PreToolUse.hooks]]\ncommand = "SECRET_CMD"\n`;

    let caught: unknown;
    try {
      applyCodexConfigPlan({
        sourceText: source,
        existingText: "",
        settingsToWrite: {},
        previousHookBlocks: [],
        timestamp: TS,
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(CodexConfigError);
    const message = caught instanceof Error ? caught.message : "";
    expect(message).not.toContain("SECRET_CMD");
  });

  it("throws CodexConfigError without quoting values when a planned setting cannot be represented in TOML", () => {
    let caught: unknown;
    try {
      applyCodexConfigPlan({
        sourceText: "",
        existingText: "",
        settingsToWrite: { secret_key: null },
        previousHookBlocks: [],
        timestamp: TS,
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(CodexConfigError);
    const message = caught instanceof Error ? caught.message : "";
    expect(message).not.toContain("secret_key");
  });

  it("preserves an agent-only hook written as an inline array under [hooks]", () => {
    const existing = `model = "gpt-5.5"

[hooks]
Stop = [{ hooks = [{ type = "command", command = "my-own-hook" }] }]
`;

    const { content } = applyCodexConfigPlan({
      sourceText: 'model = "gpt-5.5"\n',
      existingText: existing,
      settingsToWrite: { model: "gpt-5.5" },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toBe(existing);
  });

  it("preserves an empty [hooks] header above [[hooks.<Event>]] blocks", () => {
    const existing = `model = "gpt-5.5"

[hooks]

[[hooks.PreToolUse]]
matcher = "Bash"
`;

    const { content } = applyCodexConfigPlan({
      sourceText: 'model = "gpt-5.5"\n',
      existingText: existing,
      settingsToWrite: { model: "gpt-5.5" },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toBe(existing);
  });

  it.each([
    [
      "inline array under [hooks]",
      `[hooks]\nPreToolUse = [{ hooks = [{ type = "command", command = "guard" }] }]\n`,
    ],
    [
      "multi-line string command",
      `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = """\nguard --deny\n"""\n`,
    ],
    ["quoted key in hook block", `[[hooks.PreToolUse]]\n"matcher" = "Bash"\n`],
    [
      "dotted key in hook block",
      `[[hooks.PreToolUse]]\nmatcher = "Bash"\nenv.A = "b"\n`,
    ],
    [
      "sub-table under nested hook block",
      `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "guard"\n\n[hooks.PreToolUse.hooks.opts]\ntimeout = 5\n`,
    ],
  ])(
    "throws CodexConfigError instead of silently dropping or emptying source hook (%s)",
    (_label, sourceText) => {
      expect(() =>
        applyCodexConfigPlan({
          sourceText,
          existingText: "",
          settingsToWrite: {},
          previousHookBlocks: [],
          timestamp: TS,
        }),
      ).toThrow(CodexConfigError);
    },
  );

  it("restores a setting in the table before a hook block without breaking hook removal", () => {
    const hookSource = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;
    const initial = applyCodexConfigPlan({
      sourceText: `[tui]\nstatus_line = ["model"]\n\n${hookSource}`,
      existingText: "[tui]\n",
      settingsToWrite: { tui: { status_line: ["model"] } },
      previousHookBlocks: [],
      timestamp: TS,
    });
    const cleared = initial.content
      .replace(`# agup:managed ${TS}\n`, "")
      .replace('status_line = ["model"]\n', "");

    const restored = applyCodexConfigPlan({
      sourceText: `[tui]\nstatus_line = ["model"]\n\n${hookSource}`,
      existingText: cleared,
      settingsToWrite: { tui: { status_line: ["model"] } },
      previousHookBlocks: initial.hookBlocks,
      timestamp: TS,
    });
    const dropped = applyCodexConfigPlan({
      sourceText: `[tui]\nstatus_line = ["model"]\n`,
      existingText: restored.content,
      settingsToWrite: { tui: { status_line: ["model"] } },
      previousHookBlocks: restored.hookBlocks,
      timestamp: TS,
    });

    expect(dropped.content).not.toContain("[[hooks.PreToolUse]]");
    expect(dropped.content).not.toContain("agup:block-begin");
  });

  it("keeps a comment above the next table header attached to that header when inserting", () => {
    const existing = `[tui]
theme = "dark"

# notes for next section
[other]
keep = true
`;

    const { content } = applyCodexConfigPlan({
      sourceText: '[tui]\nstatus_line = ["model"]\n',
      existingText: existing,
      settingsToWrite: {
        tui: { theme: "dark", status_line: ["model"] },
        other: { keep: true },
      },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toBe(`[tui]
theme = "dark"
# agup:managed ${TS}
status_line = ["model"]

# notes for next section
[other]
keep = true
`);
  });

  it("catches invalid generated TOML (such as raw DEL \\u007F) in verifyPostCondition without leaking values", () => {
    let caught: unknown;
    try {
      applyCodexConfigPlan({
        sourceText: "",
        existingText: "",
        settingsToWrite: { note: "SECRET_DEL_\u007f" },
        previousHookBlocks: [],
        timestamp: TS,
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(CodexConfigError);
    expect(caught instanceof Error ? caught.message : "").not.toContain(
      "SECRET_DEL",
    );
  });

  it("handles files with Windows CRLF line endings without failing", () => {
    const existing = 'model = "gpt-5.5"\r\nother = "keep"\r\n';

    const { content } = applyCodexConfigPlan({
      sourceText: 'model = "gpt-5.5"\n',
      existingText: existing,
      settingsToWrite: { model: "gpt-5.5", other: "keep" },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toBe(existing);
  });

  it("names the offending header and 1-based line number on unsupported source [[array.of.tables]]", () => {
    const source = `model = "gpt-5.5"\n\n[[skills.config]]\npath = "/x"\n`;

    expect(() =>
      applyCodexConfigPlan({
        sourceText: source,
        existingText: "",
        settingsToWrite: { model: "gpt-5.5" },
        previousHookBlocks: [],
        timestamp: TS,
      }),
    ).toThrow("[[skills.config]] (line 3)");
  });

  it("preserves sub-tables of foreign [[skills.config]] entries byte-identical", () => {
    const existing = `model = "gpt-5.5"

[[skills.config]]
path = "/x"

[skills.config.extra]
enabled = true
`;

    const { content } = applyCodexConfigPlan({
      sourceText: 'model = "gpt-5.5"\n',
      existingText: existing,
      settingsToWrite: {
        model: "gpt-5.5",
        skills: { config: [{ path: "/x", extra: { enabled: true } }] },
      },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toBe(existing);
  });

  it("preserves source TOML dates and floats verbatim instead of converting dates to strings", () => {
    const source = `d = 2027-01-01\nratio = 1.0\n`;

    const { content } = applyCodexConfigPlan({
      sourceText: source,
      existingText: "",
      settingsToWrite: { d: "2027-01-01", ratio: 1 },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toContain("d = 2027-01-01");
    expect(content).toContain("ratio = 1.0");
  });

  it("delivers a multi-line source array containing inline comments before existing tables without swallowing them", () => {
    const source = `model = "x"
roots = [
  "/a", # first
  "/b",
]
z = 1

[tui]
theme = "a"
`;
    const existing = `model = "x"

[tui]
theme = "old"
`;

    const { content } = applyCodexConfigPlan({
      sourceText: source,
      existingText: existing,
      settingsToWrite: {
        model: "x",
        roots: ["/a", "/b"],
        z: 1,
        tui: { theme: "a" },
      },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toContain('  "/a", # first');
    expect(parseCodexToml(content, "out.toml")).toEqual({
      model: "x",
      roots: ["/a", "/b"],
      z: 1,
      tui: { theme: "a" },
    });
  });

  it("replaces an existing key with a multi-line source array containing inline comments above another table", () => {
    const source = `[tui]
roots = [
  "/a", # first
  "/b",
]
theme = "a"
`;
    const existing = `[tui]
roots = ["/old"]

[other]
keep = true
`;

    const { content } = applyCodexConfigPlan({
      sourceText: source,
      existingText: existing,
      settingsToWrite: {
        tui: { roots: ["/a", "/b"], theme: "a" },
        other: { keep: true },
      },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(parseCodexToml(content, "out.toml")).toEqual({
      tui: { roots: ["/a", "/b"], theme: "a" },
      other: { keep: true },
    });
  });

  it("succeeds when an empty [hooks] header is present and source delivers a hook block", () => {
    const existing = `[hooks]\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;

    const { content } = applyCodexConfigPlan({
      sourceText: source,
      existingText: existing,
      settingsToWrite: { hooks: {} },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toContain("[[hooks.PreToolUse]]");
  });

  it("succeeds when an empty [hooks] header sits above a managed hook block that is dropped", () => {
    const hookSource = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;
    const delivered = applyCodexConfigPlan({
      sourceText: hookSource,
      existingText: "[hooks]\n",
      settingsToWrite: { hooks: {} },
      previousHookBlocks: [],
      timestamp: TS,
    });

    const { content } = applyCodexConfigPlan({
      sourceText: "",
      existingText: delivered.content,
      settingsToWrite: {},
      previousHookBlocks: delivered.hookBlocks,
      timestamp: TS,
    });

    expect(content).not.toContain("[[hooks.PreToolUse]]");
  });

  it("preserves an inline-table hooks entry byte-identical when source has no hooks", () => {
    const existing = `model = "gpt-5.5"\nhooks = { Stop = [{ matcher = "a" }] }\n`;

    const { content } = applyCodexConfigPlan({
      sourceText: 'model = "gpt-5.5"\n',
      existingText: existing,
      settingsToWrite: { model: "gpt-5.5" },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toBe(existing);
  });

  it("throws CodexConfigError in verifyPostCondition when editing an inline hooks table would drop an existing hook", () => {
    const existing = `hooks = { Stop = [{ matcher = "a" }], state = { x = 1 } }\n`;

    expect(() =>
      applyCodexConfigPlan({
        sourceText: "[hooks.state]\nx = 2\n",
        existingText: existing,
        settingsToWrite: { hooks: { state: { x: 2 } } },
        previousHookBlocks: [],
        timestamp: TS,
      }),
    ).toThrow(CodexConfigError);
  });

  it("throws CodexConfigError in verifyPostCondition when an inline table prevents preserving a source TOML date type", () => {
    expect(() =>
      applyCodexConfigPlan({
        sourceText: "[t]\nd = 2027-01-01\n",
        existingText: 't = { d = "2027-01-01" }\n',
        settingsToWrite: { t: { d: "2027-01-01" } },
        previousHookBlocks: [],
        timestamp: TS,
      }),
    ).toThrow(CodexConfigError);
  });
});
