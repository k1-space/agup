import { describe, it, expect } from "bun:test";
import {
  CodexConfigError,
  extractEntryValueText,
  formatTomlPath,
  formatTomlValue,
  isSameTomlValue,
  parseCodexToml,
  parseHeaderLine,
  parseNativeCodexToml,
  parseRawCodexToml,
  scanTomlDocument,
} from "../../src/lib/codex-toml";
import { ParseError } from "../../src/lib/fs";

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

    expect(parsed).toEqual({
      updated_at: "2026-01-02T03:04:05Z",
      birthday: "2026-01-02",
    });
  });

  it("throws a sanitized ParseError without leaking file contents or secrets", () => {
    const bad = `secret = "TOP_SECRET_VALUE"\n[broken`;

    expect(() => parseCodexToml(bad, "/tmp/config.toml")).toThrow(
      new ParseError(
        "/tmp/config.toml is not a valid TOML file; settings were left unchanged. Fix the file and sync again.",
      ),
    );
  });
});

describe("parseHeaderLine and scanTomlDocument", () => {
  it("parses quoted table segments and ignores trailing comments", () => {
    expect(
      parseHeaderLine(
        '[permissions.guarded.filesystem.":workspace_roots"] # workspace',
      ),
    ).toEqual({
      kind: "table",
      path: ["permissions", "guarded", "filesystem", ":workspace_roots"],
    });
  });

  it("resolves quoted and dotted keys inside quoted tables to canonical SettingPaths", () => {
    const lines = [
      `[permissions.guarded.filesystem.":workspace_roots"]`,
      `"**/.env" = "deny"`,
      `'.' = "write"`,
      `sub.nested = true`,
    ];

    const { entries } = scanTomlDocument(lines);

    expect(entries.map((e) => e.fullPath)).toEqual([
      ["permissions", "guarded", "filesystem", ":workspace_roots", "**/.env"],
      ["permissions", "guarded", "filesystem", ":workspace_roots", "."],
      [
        "permissions",
        "guarded",
        "filesystem",
        ":workspace_roots",
        "sub",
        "nested",
      ],
    ]);
  });

  it("tracks multi-line array, multi-line string, and inline-table value spans", () => {
    const lines = [
      `roots = [`,
      `  "/a", # note`,
      `  "/b",`,
      `]`,
      `note = """`,
      `line1`,
      `"""`,
      `approval_policy = { granular = { rules = true } }`,
    ];

    const { entries } = scanTomlDocument(lines);

    expect(
      entries.map(({ fullPath, startLine, endLine, isInlineTable }) => ({
        fullPath,
        startLine,
        endLine,
        isInlineTable,
      })),
    ).toEqual([
      { fullPath: ["roots"], startLine: 0, endLine: 3, isInlineTable: false },
      { fullPath: ["note"], startLine: 4, endLine: 6, isInlineTable: false },
      {
        fullPath: ["approval_policy"],
        startLine: 7,
        endLine: 7,
        isInlineTable: true,
      },
    ]);
  });

  it("marks sub-tables of an array-of-tables entry as inArrayTable", () => {
    const lines = [
      `[[skills.config]]`,
      `path = "/x"`,
      `[skills.config.extra]`,
      `enabled = true`,
      `[[hooks.PreToolUse]]`,
      `matcher = "Bash"`,
      `[[hooks.PreToolUse.hooks]]`,
      `command = "guard"`,
      `[hooks.PreToolUse.hooks.opts]`,
      `timeout = 5`,
      `[other]`,
      `keep = true`,
    ];

    const { entries } = scanTomlDocument(lines);

    expect(
      entries.map(({ fullPath, inArrayTable }) => ({ fullPath, inArrayTable })),
    ).toEqual([
      { fullPath: ["skills", "config", "path"], inArrayTable: true },
      {
        fullPath: ["skills", "config", "extra", "enabled"],
        inArrayTable: true,
      },
      { fullPath: ["hooks", "PreToolUse", "matcher"], inArrayTable: true },
      {
        fullPath: ["hooks", "PreToolUse", "hooks", "command"],
        inArrayTable: true,
      },
      {
        fullPath: ["hooks", "PreToolUse", "hooks", "opts", "timeout"],
        inArrayTable: true,
      },
      { fullPath: ["other", "keep"], inArrayTable: false },
    ]);
  });
});

describe("formatTomlPath and formatTomlValue", () => {
  it("quotes non-bare path segments while keeping bare segments unquoted", () => {
    expect(
      formatTomlPath([
        "permissions",
        "guarded",
        "filesystem",
        ":workspace_roots",
        "**/.env",
      ]),
    ).toBe('permissions.guarded.filesystem.":workspace_roots"."**/.env"');
  });

  it("formats nested inline tables and arrays", () => {
    expect(
      formatTomlValue({ granular: { rules: true, allow: ["a", "b"] } }),
    ).toBe('{ granular = { rules = true, allow = ["a", "b"] } }');
  });

  it("rejects null values with CodexConfigError", () => {
    expect(() => formatTomlValue(null)).toThrow(CodexConfigError);
  });

  it("extracts verbatim value text for dates, floats, and multi-line arrays", () => {
    const lines = [
      "d = 2027-01-01",
      "ratio = 1.0",
      "roots = [",
      '  "/a",',
      "]",
    ];
    const { entries } = scanTomlDocument(lines);

    expect(entries.map((entry) => extractEntryValueText(lines, entry))).toEqual(
      ["2027-01-01", "1.0", '[\n  "/a",\n]'],
    );
  });

  it("distinguishes TOML dates from plain strings in isSameTomlValue", () => {
    const asDate = parseNativeCodexToml("d = 2027-01-01\n", "a.toml");
    const asString = parseNativeCodexToml('d = "2027-01-01"\n', "b.toml");

    expect(isSameTomlValue(asDate, asString)).toBe(false);
  });

  it("preserves [[hooks.<Event>]] arrays in parseRawCodexToml", () => {
    const toml =
      'model = "gpt-5.5"\n\n[[hooks.PreToolUse]]\nmatcher = "Bash"\n';

    expect(parseRawCodexToml(toml, "config.toml")).toEqual({
      model: "gpt-5.5",
      hooks: { PreToolUse: [{ matcher: "Bash" }] },
    });
  });
});
