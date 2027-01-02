import { describe, it, expect } from "bun:test";
import {
  applyCodexConfigPlan,
  CodexConfigError,
  parseCodexToml,
} from "../../src/lib/codex-config";
import { ParseError } from "../../src/lib/fs";

const TS = "2026-01-01T00:00:00Z";

describe("applyCodexConfigPlan — hook blocks", () => {
  it("delivers a canonical hook block with nested sub-blocks wrapped in markers", () => {
    const existing = `model = "x"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;

    const { content } = applyCodexConfigPlan({
      sourceText: source,
      existingText: existing,
      settingsToWrite: { model: "x" },
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toBe(
      `model = "x"\n\n# agup:block-begin hooks.PreToolUse ${TS}\n[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n# agup:block-end hooks.PreToolUse\n`,
    );
  });

  it("dedupes an existing hook block whose fields are authored in a different order", () => {
    const existing = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ncommand = "echo hi"\ntype = "command"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "echo hi"\n`;

    const { content } = applyCodexConfigPlan({
      sourceText: source,
      existingText: existing,
      settingsToWrite: {},
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content).toBe(existing);
  });

  it("does not dedupe a hook block whose nested entries are in a different sequence", () => {
    const existing = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "a"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "b"\n`;
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "b"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "a"\n`;

    const { content } = applyCodexConfigPlan({
      sourceText: source,
      existingText: existing,
      settingsToWrite: {},
      previousHookBlocks: [],
      timestamp: TS,
    });

    expect(content.match(/\[\[hooks\.PreToolUse\]\]/g)?.length).toBe(2);
  });

  it("replaces an edited canonical hook block rather than appending a duplicate", () => {
    const oldSource = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "old"\n`;
    const first = applyCodexConfigPlan({
      sourceText: oldSource,
      existingText: `model = "x"\n`,
      settingsToWrite: { model: "x" },
      previousHookBlocks: [],
      timestamp: TS,
    });
    const editedSource = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = "new"\n`;

    const { content } = applyCodexConfigPlan({
      sourceText: editedSource,
      existingText: first.content,
      settingsToWrite: { model: "x" },
      previousHookBlocks: first.hookBlocks,
      timestamp: TS,
    });

    expect(content.match(/\[\[hooks\.PreToolUse\]\]/g)?.length).toBe(1);
    expect(content).toContain('command = "new"');
    expect(content).not.toContain('command = "old"');
  });

  it("removes only the marked block when an identical unmarked hand-added block sits alongside it", () => {
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;
    const first = applyCodexConfigPlan({
      sourceText: source,
      existingText: "",
      settingsToWrite: {},
      previousHookBlocks: [],
      timestamp: TS,
    });
    const withHandAdded = `${first.content}\n\n[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;

    const { content } = applyCodexConfigPlan({
      sourceText: "",
      existingText: withHandAdded,
      settingsToWrite: {},
      previousHookBlocks: first.hookBlocks,
      timestamp: TS,
    });

    expect(content.match(/\[\[hooks\.PreToolUse\]\]/g)?.length).toBe(1);
    expect(content).not.toContain("agup:block-begin");
  });

  it("keeps a pre-existing unmarked hook block after the source drops it", () => {
    const existing = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;
    const first = applyCodexConfigPlan({
      sourceText: existing,
      existingText: existing,
      settingsToWrite: {},
      previousHookBlocks: [],
      timestamp: TS,
    });

    const { content } = applyCodexConfigPlan({
      sourceText: "",
      existingText: first.content,
      settingsToWrite: {},
      previousHookBlocks: first.hookBlocks,
      timestamp: TS,
    });

    expect(content).toBe(existing);
  });

  it("preserves a user comment between a hook block and its closing marker on removal", () => {
    const source = `[[hooks.PreToolUse]]\nmatcher = "Bash"\n`;
    const first = applyCodexConfigPlan({
      sourceText: source,
      existingText: "",
      settingsToWrite: {},
      previousHookBlocks: [],
      timestamp: TS,
    });
    const withComment = first.content.replace(
      "# agup:block-end hooks.PreToolUse",
      "# keep me\n# agup:block-end hooks.PreToolUse",
    );

    const { content } = applyCodexConfigPlan({
      sourceText: "",
      existingText: withComment,
      settingsToWrite: {},
      previousHookBlocks: first.hookBlocks,
      timestamp: TS,
    });

    expect(content).toBe("# keep me\n");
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
});
