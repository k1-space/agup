import { ParseError } from "./fs";
import {
  isJsonObject,
  isNonEmptyObject,
  type JsonObject,
  type JsonValue,
} from "./json-value";
import type { SettingPath } from "./last-sync";

export class CodexConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CodexConfigError";
  }
}

export type ScannedHeader = {
  lineIndex: number;
  kind: "table" | "arrayTable";
  path: SettingPath;
  regionEnd: number;
  inArrayTable: boolean;
};

export type ScannedEntry = {
  tablePath: SettingPath;
  keyPath: SettingPath;
  fullPath: SettingPath;
  startLine: number;
  endLine: number;
  valueStartCol: number;
  valueEndCol: number;
  isInlineTable: boolean;
  inArrayTable: boolean;
};

export type ScannedToml = {
  headers: ScannedHeader[];
  entries: ScannedEntry[];
};

const BARE_KEY_RE = /^[A-Za-z0-9_-]+/;

export function samePath(a: SettingPath, b: SettingPath): boolean {
  return a.length === b.length && a.every((seg, i) => seg === b[i]);
}

export function isPathPrefix(prefix: SettingPath, path: SettingPath): boolean {
  return (
    prefix.length <= path.length && prefix.every((seg, i) => path[i] === seg)
  );
}

export function formatTomlKeySegment(segment: string): string {
  return /^[A-Za-z0-9_-]+$/.test(segment) ? segment : JSON.stringify(segment);
}

export function formatTomlPath(path: SettingPath): string {
  return path.map(formatTomlKeySegment).join(".");
}

export function formatTomlValue(value: JsonValue): string {
  if (value === null) {
    throw new CodexConfigError("Codex config.toml cannot represent null.");
  }
  if (typeof value === "boolean" || typeof value === "string") {
    return JSON.stringify(value);
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new CodexConfigError(
        "Codex config.toml cannot represent non-finite numbers.",
      );
    }
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(formatTomlValue).join(", ")}]`;
  }
  const pairs = Object.entries(value).map(
    ([k, v]) => `${formatTomlKeySegment(k)} = ${formatTomlValue(v)}`,
  );
  return pairs.length === 0 ? "{}" : `{ ${pairs.join(", ")} }`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isTemporalLike(value: object): value is { toJSON: () => unknown } {
  const proto = Object.getPrototypeOf(value);
  return (
    proto !== Object.prototype &&
    proto !== null &&
    "toJSON" in value &&
    typeof value.toJSON === "function"
  );
}

// Bun.TOML.parse returns Temporal instances for TOML dates/times; normalizing
// non-plain objects with toJSON() keeps them as strings so isJsonObject never
// mistakes a timestamp for an empty table.
function normalizeTomlValue(value: unknown): JsonValue {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (Array.isArray(value)) return value.map(normalizeTomlValue);
  if (typeof value === "object") {
    if (isTemporalLike(value)) {
      return normalizeTomlValue(value.toJSON());
    }
    const out: JsonObject = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = normalizeTomlValue(v);
    }
    return out;
  }
  throw new CodexConfigError("Unsupported value in Codex config.toml.");
}

// Compares native Bun.TOML.parse values without conflating TOML dates/times
// (Temporal instances) with plain strings.
export function isSameTomlValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, i) => isSameTomlValue(item, b[i]))
    );
  }
  if (typeof a === "object" && typeof b === "object") {
    const aTemp = isTemporalLike(a);
    const bTemp = isTemporalLike(b);
    if (aTemp || bTemp) {
      return (
        aTemp &&
        bTemp &&
        Object.getPrototypeOf(a) === Object.getPrototypeOf(b) &&
        a.toJSON() === b.toJSON()
      );
    }
    if (!isRecord(a) || !isRecord(b)) return false;
    const aKeys = Object.keys(a);
    const bKeys = Object.keys(b);
    if (aKeys.length !== bKeys.length) return false;
    return aKeys.every(
      (k) => Object.hasOwn(b, k) && isSameTomlValue(a[k], b[k]),
    );
  }
  return false;
}

// [[hooks.<Event>]] entries are managed as whole blocks, not as key/value
// settings, while [hooks.state.*] tables remain ordinary settings.
export function stripHookArrays(root: JsonObject): JsonObject {
  if (!Object.hasOwn(root, "hooks") || !isJsonObject(root.hooks)) return root;
  const kept: JsonObject = {};
  let stripped = false;
  for (const [k, v] of Object.entries(root.hooks)) {
    if (Array.isArray(v)) {
      stripped = true;
    } else {
      kept[k] = v;
    }
  }
  if (!stripped) return root;
  const result: JsonObject = { ...root };
  if (isNonEmptyObject(kept)) {
    result.hooks = kept;
  } else {
    delete result.hooks;
  }
  return result;
}

export function parseNativeCodexToml(
  text: string,
  path: string,
): Record<string, unknown> {
  let raw: unknown;
  try {
    raw = Bun.TOML.parse(text);
  } catch {
    throw new ParseError(
      `${path} is not a valid TOML file; settings were left unchanged. Fix the file and sync again.`,
    );
  }
  if (!isRecord(raw)) {
    throw new ParseError(
      `${path} is not a valid TOML table; settings were left unchanged. Fix the file and sync again.`,
    );
  }
  return raw;
}

export function parseRawCodexToml(text: string, path: string): JsonObject {
  const normalized = normalizeTomlValue(parseNativeCodexToml(text, path));
  if (!isJsonObject(normalized)) {
    throw new ParseError(
      `${path} is not a valid TOML table; settings were left unchanged. Fix the file and sync again.`,
    );
  }
  return normalized;
}

export function parseCodexToml(text: string, path: string): JsonObject {
  return stripHookArrays(parseRawCodexToml(text, path));
}

export function extractEntryValueText(
  lines: string[],
  entry: ScannedEntry,
): string {
  if (entry.startLine === entry.endLine) {
    return (lines[entry.startLine] ?? "").slice(
      entry.valueStartCol,
      entry.valueEndCol,
    );
  }
  const first = (lines[entry.startLine] ?? "").slice(entry.valueStartCol);
  const middle = lines.slice(entry.startLine + 1, entry.endLine);
  const last = (lines[entry.endLine] ?? "").slice(0, entry.valueEndCol);
  return [first, ...middle, last].join("\n");
}

function skipWs(s: string, pos: number): number {
  let i = pos;
  while (i < s.length && (s[i] === " " || s[i] === "\t")) i++;
  return i;
}

function parseBasicString(
  s: string,
  start: number,
): { value: string; end: number } | null {
  let out = "";
  let i = start + 1;
  while (i < s.length) {
    const c = s[i];
    if (c === '"') return { value: out, end: i + 1 };
    if (c === "\\") {
      const next = s[i + 1];
      if (next === undefined) return null;
      if (next === "u" || next === "U") {
        const len = next === "u" ? 4 : 8;
        const hex = s.slice(i + 2, i + 2 + len);
        if (hex.length !== len || !/^[0-9A-Fa-f]+$/.test(hex)) return null;
        const code = parseInt(hex, 16);
        if (code > 0x10ffff) return null;
        out += String.fromCodePoint(code);
        i += 2 + len;
        continue;
      }
      const escapes: Record<string, string> = {
        '"': '"',
        "\\": "\\",
        b: "\b",
        f: "\f",
        n: "\n",
        r: "\r",
        t: "\t",
      };
      out += escapes[next] ?? next;
      i += 2;
      continue;
    }
    out += c;
    i++;
  }
  return null;
}

function parseKeySegment(
  s: string,
  start: number,
): { key: string; end: number } | null {
  const i = skipWs(s, start);
  const c = s[i];
  if (c === '"') {
    const parsed = parseBasicString(s, i);
    return parsed ? { key: parsed.value, end: parsed.end } : null;
  }
  if (c === "'") {
    const close = s.indexOf("'", i + 1);
    if (close === -1) return null;
    return { key: s.slice(i + 1, close), end: close + 1 };
  }
  const match = s.slice(i).match(BARE_KEY_RE);
  if (!match) return null;
  return { key: match[0], end: i + match[0].length };
}

export function parseDottedKey(
  s: string,
  start: number,
): { path: string[]; end: number } | null {
  const first = parseKeySegment(s, start);
  if (!first) return null;
  const path = [first.key];
  let pos = skipWs(s, first.end);
  while (s[pos] === ".") {
    const next = parseKeySegment(s, pos + 1);
    if (!next) return null;
    path.push(next.key);
    pos = skipWs(s, next.end);
  }
  return { path, end: pos };
}

export function parseHeaderLine(
  line: string,
): { kind: "table" | "arrayTable"; path: SettingPath } | null {
  const start = skipWs(line, 0);
  if (line[start] !== "[") return null;
  const isArray = line[start + 1] === "[";
  const parsed = parseDottedKey(line, start + (isArray ? 2 : 1));
  if (!parsed) return null;
  const afterKey = skipWs(line, parsed.end);
  const close = isArray ? "]]" : "]";
  if (!line.startsWith(close, afterKey)) return null;
  const tail = line.slice(afterKey + close.length).trim();
  if (tail !== "" && !tail.startsWith("#")) return null;
  return {
    kind: isArray ? "arrayTable" : "table",
    path: parsed.path,
  };
}

function scanSingleLineString(line: string, start: number): number {
  const quote = line[start];
  let i = start + 1;
  while (i < line.length) {
    if (quote === '"' && line[i] === "\\") {
      i += 2;
      continue;
    }
    if (line[i] === quote) return i + 1;
    i++;
  }
  return line.length;
}

function scanMultilineString(
  lines: string[],
  startLine: number,
  startCol: number,
  quote: '"' | "'",
): { endLine: number; endCol: number } {
  const delim = quote.repeat(3);
  let lineIdx = startLine;
  let col = startCol + 3;
  while (lineIdx < lines.length) {
    const line = lines[lineIdx] ?? "";
    while (col < line.length) {
      if (quote === '"' && line[col] === "\\") {
        col += 2;
        continue;
      }
      if (line.startsWith(delim, col)) {
        let endCol = col + 3;
        while (
          endCol < line.length &&
          line[endCol] === quote &&
          endCol < col + 5
        ) {
          endCol++;
        }
        return { endLine: lineIdx, endCol };
      }
      col++;
    }
    lineIdx++;
    col = 0;
  }
  const last = lines.length - 1;
  return { endLine: last, endCol: (lines[last] ?? "").length };
}

function scanBracketed(
  lines: string[],
  startLine: number,
  startCol: number,
  open: "[" | "{",
  close: "]" | "}",
): { endLine: number; endCol: number } {
  let depth = 0;
  let lineIdx = startLine;
  let col = startCol;
  while (lineIdx < lines.length) {
    const line = lines[lineIdx] ?? "";
    while (col < line.length) {
      const c = line[col];
      if (c === "#") break;
      if (c === '"' || c === "'") {
        if (line.startsWith(c.repeat(3), col)) {
          const end = scanMultilineString(lines, lineIdx, col, c);
          lineIdx = end.endLine;
          col = end.endCol;
          break;
        }
        col = scanSingleLineString(line, col);
        continue;
      }
      if (c === open) depth++;
      else if (c === close) {
        depth--;
        if (depth === 0) return { endLine: lineIdx, endCol: col + 1 };
      }
      col++;
    }
    if (lineIdx < lines.length && col >= (lines[lineIdx] ?? "").length) {
      lineIdx++;
      col = 0;
    } else if (lineIdx < lines.length && (lines[lineIdx] ?? "")[col] === "#") {
      lineIdx++;
      col = 0;
    }
  }
  const last = lines.length - 1;
  return { endLine: last, endCol: (lines[last] ?? "").length };
}

function scanValueEnd(
  lines: string[],
  startLine: number,
  startCol: number,
): { endLine: number; endCol: number; isInlineTable: boolean } {
  const line = lines[startLine] ?? "";
  if (line.startsWith('"""', startCol)) {
    return {
      ...scanMultilineString(lines, startLine, startCol, '"'),
      isInlineTable: false,
    };
  }
  if (line.startsWith("'''", startCol)) {
    return {
      ...scanMultilineString(lines, startLine, startCol, "'"),
      isInlineTable: false,
    };
  }
  const first = line[startCol];
  if (first === '"' || first === "'") {
    return {
      endLine: startLine,
      endCol: scanSingleLineString(line, startCol),
      isInlineTable: false,
    };
  }
  if (first === "[") {
    return {
      ...scanBracketed(lines, startLine, startCol, "[", "]"),
      isInlineTable: false,
    };
  }
  if (first === "{") {
    return {
      ...scanBracketed(lines, startLine, startCol, "{", "}"),
      isInlineTable: true,
    };
  }
  const bare = line.slice(startCol).match(/^[^\s#]+/);
  return {
    endLine: startLine,
    endCol: startCol + (bare ? bare[0].length : 0),
    isInlineTable: false,
  };
}

export function scanTomlDocument(lines: string[]): ScannedToml {
  const headers: ScannedHeader[] = [];
  const entries: ScannedEntry[] = [];
  const arrayTablePaths: SettingPath[] = [];
  let currentTable: SettingPath = [];
  let inArrayTable = false;

  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) {
      i++;
      continue;
    }
    const header = parseHeaderLine(line);
    if (header) {
      if (headers.length > 0) {
        const prev = headers[headers.length - 1];
        if (prev) prev.regionEnd = i;
      }
      if (header.kind === "arrayTable") {
        arrayTablePaths.push(header.path);
        inArrayTable = true;
      } else {
        inArrayTable = arrayTablePaths.some(
          (arrayPath) =>
            arrayPath.length < header.path.length &&
            isPathPrefix(arrayPath, header.path),
        );
      }
      headers.push({
        lineIndex: i,
        kind: header.kind,
        path: header.path,
        regionEnd: lines.length,
        inArrayTable,
      });
      currentTable = header.path;
      i++;
      continue;
    }
    const key = parseDottedKey(line, 0);
    if (!key || line[key.end] !== "=") {
      i++;
      continue;
    }
    const valueStartCol = skipWs(line, key.end + 1);
    const { endLine, endCol, isInlineTable } = scanValueEnd(
      lines,
      i,
      valueStartCol,
    );
    entries.push({
      tablePath: currentTable,
      keyPath: key.path,
      fullPath: [...currentTable, ...key.path],
      startLine: i,
      endLine,
      valueStartCol,
      valueEndCol: endCol,
      isInlineTable,
      inArrayTable,
    });
    i = endLine + 1;
  }

  return { headers, entries };
}
