// Surgical, format-preserving merge of canonical managed keys into an
// existing Codex config.toml.
//
// Domain model
// ------------
// A managed key is addressed as a (tablePath, key) pair. tablePath is "" for
// the top-level region, or a dotted header name such as "features" or
// "mcp_servers.shortcut". The set of managed keys is exactly what the canonical
// source TOML declares; the target's own unmanaged keys/tables are never in it.
//
// Per managed key there are three cases against the target:
//   1. key present in its table region  -> replace the value token in place,
//      leaving the key text, spacing, and any inline comment byte-identical.
//   2. table region exists but key absent -> append the key line at the end of
//      that region's content.
//   3. table absent -> append the table header + key line at EOF.
//
// A managed hook block is a `[[hooks.<Event>]]` array-of-tables entry,
// optionally nesting `[[hooks.<Event>.hooks]]` sub-entries. Hook blocks are
// managed as whole units, not per-key: a canonical block is appended verbatim
// at EOF unless a structurally identical block (same fields and nested
// entries, order-insensitive per field) already exists in the target. Existing
// hook blocks — canonical or hand-added — are never rewritten or removed, so
// editing a canonical block's fields adds a new block alongside the old one
// rather than replacing it, and a hand-added block under the same event that
// happens to be content-identical to a canonical one is indistinguishable
// from "already delivered" (both are safe no-ops, never data loss).
//
// The target is never re-serialized: it is treated as an array of text lines,
// only managed lines/blocks are edited or inserted, so comments, blank lines,
// key order, and every unmanaged/unknown construct (including non-hooks
// arrays-of-tables such as `[[skills.config]]`) stay byte-identical.

import {
  isJsonObject,
  isNonEmptyObject,
  isSameValue,
  valueAt,
  type JsonObject,
  type JsonValue,
} from "./json-value";
import { pathKey, type SettingPath } from "./last-sync";
import {
  CodexConfigError,
  extractEntryValueText,
  formatTomlKeySegment,
  formatTomlPath,
  formatTomlValue,
  isPathPrefix,
  isSameTomlValue,
  parseCodexToml,
  parseNativeCodexToml,
  parseRawCodexToml,
  samePath,
  scanTomlDocument,
  stripHookArrays,
  type ScannedEntry,
  type ScannedToml,
} from "./codex-toml";

export { CodexConfigError, parseCodexToml };

const MANAGED_TAG = "agup:managed";
const BLOCK_BEGIN = "agup:block-begin";
const BLOCK_END = "agup:block-end";

// One primitive for every marker kind (scalar tag, hook begin, hook end):
// `# <tag> [label] [timestamp]`. `matchLine` checks a candidate line against
// the same (tag, label) with the timestamp left free (prefix) or absent
// (exact) — reused for scalars, hooks, and any future managed-unit kind.
function marker(tag: string, label: string, timestamp?: string): string {
  return ["#", tag, label, timestamp].filter((p) => p).join(" ");
}

function matchLine(
  line: string | undefined,
  tag: string,
  label: string,
  exact: boolean,
): boolean {
  const t = (line ?? "").trim();
  const prefix = marker(tag, label);
  return exact ? t === prefix : t === prefix || t.startsWith(`${prefix} `);
}

type ManagedEntry = { tablePath: string; key: string; valueText: string };

// The set of managed keys/blocks agup wrote into the target on the last sync.
// Persisted opaquely by sync.ts; codex-config.ts owns its schema. Removal is
// driven off it: a key/block that was ours last time and is gone from the
// current source is deleted — but only if the target still holds our written
// bytes verbatim, so a value the user has since adopted is preserved.
export type CodexFootprint = {
  scalars: { tablePath: string; key: string; valueText: string }[];
  hookBlocks: string[]; // canonicalizeHookBlock() strings
};

// Length of a quoted-string token at the start of `s`, starting at its
// opening quote. Basic strings (`"`) support backslash escapes; literal
// strings (`'`) don't, per TOML.
function stringSpanLength(s: string): number {
  const quote = s[0];
  for (let i = 1; i < s.length; i++) {
    if (s[i] === "\\" && quote === '"') {
      i++;
      continue;
    }
    if (s[i] === quote) return i + 1;
  }
  return s.length;
}

// Length of a TOML inline array token at the start of `s`, starting at its
// opening `[`. Bracket-matches rather than stopping at whitespace, since
// array elements are comma- and space-separated; quoted elements are
// skipped whole so a `]` or `,` inside a string doesn't miscount nesting.
function arraySpanLength(s: string): number {
  let depth = 0;
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '"' || c === "'") {
      i += stringSpanLength(s.slice(i));
      continue;
    }
    if (c === "[") {
      depth++;
      i++;
      continue;
    }
    if (c === "]") {
      depth--;
      i++;
      if (depth === 0) return i;
      continue;
    }
    i++;
  }
  return s.length;
}

// Length of the scalar value token at the start of `s` (after the `=` gap).
// Stops before any trailing inline comment or whitespace so the comment and
// spacing are preserved as the line's trailer.
function valueSpanLength(s: string): number {
  const first = s[0];
  if (first === '"' || first === "'") return stringSpanLength(s);
  if (first === "[") return arraySpanLength(s);
  const bare = s.match(/^[^\s#]+/);
  return bare ? bare[0].length : 0;
}

function isHeader(line: string): boolean {
  const t = line.trim();
  return t.startsWith("[") && t.endsWith("]");
}

function keyLineRegex(key: string): RegExp {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^\\s*${escaped}\\s*=`);
}

type ScalarField = { key: string; valueText: string };

function parseScalarField(line: string): ScalarField | null {
  const m = line.match(/^\s*([A-Za-z0-9_-]+)\s*=(.*)$/);
  if (!m) return null;
  const key = m[1] ?? "";
  const afterEq = m[2] ?? "";
  const ws = afterEq.match(/^\s*/)?.[0] ?? "";
  const rest = afterEq.slice(ws.length);
  const valueText = rest.slice(0, valueSpanLength(rest));
  return { key, valueText };
}

function parseManagedEntries(source: string): ManagedEntry[] {
  const entries: ManagedEntry[] = [];
  let current = "";
  let skip = false; // inside an array-of-tables element: not a managed scalar table
  for (const line of source.split("\n")) {
    const t = line.trim();
    if (t.startsWith("[[") && t.endsWith("]]")) {
      skip = true;
      continue;
    }
    if (isHeader(line)) {
      current = t.slice(1, -1);
      skip = false;
      continue;
    }
    if (skip) continue;
    const field = parseScalarField(line);
    if (!field) continue;
    entries.push({
      tablePath: current,
      key: field.key,
      valueText: field.valueText,
    });
  }
  return entries;
}

function findHeaderIndex(lines: string[], tablePath: string): number {
  const target = `[${tablePath}]`;
  return lines.findIndex((l) => l.trim() === target);
}

function regionEnd(lines: string[], start: number): number {
  for (let i = start; i < lines.length; i++) {
    if (isHeader(lines[i] ?? "")) return i;
  }
  return lines.length;
}

function replaceValue(line: string, valueText: string): string {
  const eq = line.indexOf("=");
  const prefix = line.slice(0, eq + 1);
  const afterEq = line.slice(eq + 1);
  const ws = afterEq.match(/^\s*/)?.[0] ?? "";
  const rest = afterEq.slice(ws.length);
  const trailer = rest.slice(valueSpanLength(rest));
  return prefix + ws + valueText + trailer;
}

function applyEntry(
  lines: string[],
  entry: ManagedEntry,
  timestamp: string,
): void {
  const { tablePath, key, valueText } = entry;
  const headerIdx = tablePath === "" ? -1 : findHeaderIndex(lines, tablePath);

  if (tablePath !== "" && headerIdx === -1) {
    // Case 3: table absent — append header + key at EOF.
    const last = lines[lines.length - 1] ?? "";
    if (lines.length > 0 && last.trim() !== "") lines.push("");
    lines.push(
      `[${tablePath}]`,
      marker(MANAGED_TAG, "", timestamp),
      `${key} = ${valueText}`,
    );
    return;
  }

  const start = tablePath === "" ? 0 : headerIdx + 1;
  const end = regionEnd(lines, start);
  const re = keyLineRegex(key);
  for (let i = start; i < end; i++) {
    const line = lines[i] ?? "";
    if (re.test(line)) {
      // A same-value resync touches neither the key line nor its marker's
      // timestamp, so an unrelated re-sync never dirties a file agup already
      // wrote the current value into.
      const unchanged = parseScalarField(line)?.valueText === valueText;
      const alreadyMarked = matchLine(lines[i - 1], MANAGED_TAG, "", false);
      lines[i] = replaceValue(line, valueText); // Case 1: replace in place.
      if (!unchanged || !alreadyMarked) {
        if (alreadyMarked) {
          lines[i - 1] = marker(MANAGED_TAG, "", timestamp);
        } else {
          lines.splice(i, 0, marker(MANAGED_TAG, "", timestamp));
        }
      }
      return;
    }
  }

  // Case 2: table exists, key absent — insert after the region's last content line.
  let insertAt = start;
  for (let i = start; i < end; i++) {
    if ((lines[i] ?? "").trim() !== "") insertAt = i + 1;
  }
  lines.splice(
    insertAt,
    0,
    marker(MANAGED_TAG, "", timestamp),
    `${key} = ${valueText}`,
  );
}

type HookBlock = {
  event: string;
  fields: ScalarField[];
  nested: ScalarField[][];
};

// Extracts `[[hooks.<Event>]]` blocks (with nested `[[hooks.<Event>.hooks]]`
// sub-entries) from TOML text. Any other array-of-tables header — foreign, or
// a nested hooks header that doesn't follow its own parent — ends hook
// tracking until the next `[[hooks.<Event>]]` header, leaving that content
// untouched by this parse (it stays governed by parseManagedEntries's skip).
function parseHookBlocks(text: string): HookBlock[] {
  const blocks: HookBlock[] = [];
  let currentBlock: HookBlock | null = null;
  let currentNested: ScalarField[] | null = null;

  for (const line of text.split("\n")) {
    const t = line.trim();
    if (t.startsWith("[[") && t.endsWith("]]")) {
      const path = t.slice(2, -2).trim();
      const parentMatch = path.match(/^hooks\.([^.]+)$/);
      const nestedMatch = path.match(/^hooks\.([^.]+)\.hooks$/);
      if (parentMatch) {
        currentBlock = { event: parentMatch[1] ?? "", fields: [], nested: [] };
        blocks.push(currentBlock);
        currentNested = null;
      } else if (
        nestedMatch &&
        currentBlock &&
        currentBlock.event === nestedMatch[1]
      ) {
        currentNested = [];
        currentBlock.nested.push(currentNested);
      } else {
        currentBlock = null;
        currentNested = null;
      }
      continue;
    }
    if (isHeader(line)) {
      currentBlock = null;
      currentNested = null;
      continue;
    }
    if (!currentBlock) continue;
    const field = parseScalarField(line);
    if (!field) continue;
    (currentNested ?? currentBlock.fields).push(field);
  }
  return blocks;
}

// Canonical string for a hook block: field order within each fields/nested
// entry is normalized (so reordered-but-equivalent keys compare equal), while
// the sequence of nested entries is preserved (their order is meaningful —
// multiple hooks under one event run in that order).
function canonicalizeFields(fields: ScalarField[]): string {
  return fields
    .map((f) => `${f.key}=${f.valueText}`)
    .sort()
    .join("\n");
}

function canonicalizeHookBlock(block: HookBlock): string {
  return JSON.stringify({
    event: block.event,
    fields: canonicalizeFields(block.fields),
    nested: block.nested.map(canonicalizeFields),
  });
}

function serializeHookBlock(block: HookBlock, timestamp: string): string[] {
  const lines = [
    marker(BLOCK_BEGIN, `hooks.${block.event}`, timestamp),
    `[[hooks.${block.event}]]`,
    ...block.fields.map((f) => `${f.key} = ${f.valueText}`),
  ];
  for (const nested of block.nested) {
    lines.push("", `[[hooks.${block.event}.hooks]]`);
    for (const f of nested) lines.push(`${f.key} = ${f.valueText}`);
  }
  lines.push(marker(BLOCK_END, `hooks.${block.event}`));
  return lines;
}

function applyHookBlocks(
  lines: string[],
  sourceBlocks: HookBlock[],
  existingBlocks: HookBlock[],
  timestamp: string,
): void {
  const present = new Set(existingBlocks.map(canonicalizeHookBlock));
  for (const block of sourceBlocks) {
    const canonical = canonicalizeHookBlock(block);
    if (present.has(canonical)) continue;
    const last = lines[lines.length - 1] ?? "";
    if (lines.length > 0 && last.trim() !== "") lines.push("");
    lines.push(...serializeHookBlock(block, timestamp));
    present.add(canonical);
  }
}

// [start, end) line range of a table region, or null if the table is absent.
// The top-level region ("") runs from the file start to the first header.
function tableRegion(
  lines: string[],
  tablePath: string,
): [number, number] | null {
  if (tablePath === "") return [0, regionEnd(lines, 0)];
  const headerIdx = findHeaderIndex(lines, tablePath);
  if (headerIdx === -1) return null;
  return [headerIdx + 1, regionEnd(lines, headerIdx + 1)];
}

// Removal is conditional: delete a managed scalar only when it was in the
// previous footprint, is gone from the current source, AND the target line
// still holds the exact value agup wrote. A live value that differs means the
// user adopted the key — preserve it.
function removeDroppedScalars(
  lines: string[],
  previous: CodexFootprint,
  current: ManagedEntry[],
): void {
  const currentAddresses = new Set(
    current.map((e) => `${e.tablePath}\n${e.key}`),
  );
  for (const fp of previous.scalars) {
    if (currentAddresses.has(`${fp.tablePath}\n${fp.key}`)) continue;
    const region = tableRegion(lines, fp.tablePath);
    if (region === null) continue;
    const [start, end] = region;
    const re = keyLineRegex(fp.key);
    for (let i = start; i < end; i++) {
      const line = lines[i] ?? "";
      if (!re.test(line)) continue;
      const field = parseScalarField(line);
      if (field && field.valueText === fp.valueText) {
        const deleteFrom = matchLine(lines[i - 1], MANAGED_TAG, "", false)
          ? i - 1
          : i;
        lines.splice(deleteFrom, i - deleteFrom + 1);
      }
      break;
    }
  }
}

// Stops at the next header/array-of-tables entry so an unrelated block's
// closing marker is never paired with this one.
function findClosingMarker(
  lines: string[],
  from: number,
  label: string,
): number {
  for (let i = from; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (matchLine(line, BLOCK_END, label, true)) return i;
    const t = line.trim();
    if (isHeader(line) || (t.startsWith("[[") && t.endsWith("]]"))) return -1;
  }
  return -1;
}

function findOpeningMarker(
  lines: string[],
  from: number,
  label: string,
): number {
  for (let i = from; i >= 0; i--) {
    const line = lines[i] ?? "";
    if (matchLine(line, BLOCK_BEGIN, label, false)) return i;
    const t = line.trim();
    const unrelatedBlockMarker =
      t.startsWith(`# ${BLOCK_BEGIN}`) || t.startsWith(`# ${BLOCK_END}`);
    if (t !== "" && (!t.startsWith("#") || unrelatedBlockMarker)) return -1;
  }
  return -1;
}

type HookBlockRange = {
  canonical: string;
  start: number;
  end: number;
  beginMarkerLine: number;
  endMarkerLine: number;
};

// Canonical equality alone can't establish ownership of a block — a user can
// hand-write content identical to what agup would generate. A paired opening
// annotation is the ownership proof that authorizes removal.
function hookBlockRanges(lines: string[]): HookBlockRange[] {
  const ranges: HookBlockRange[] = [];
  let current: {
    block: HookBlock;
    start: number;
    lastStructural: number;
  } | null = null;
  let currentNested: ScalarField[] | null = null;

  const flush = (): void => {
    if (current !== null) {
      const { block, start, lastStructural } = current;
      const label = `hooks.${block.event}`;
      const end = lastStructural + 1;
      const beginMarkerLine = findOpeningMarker(lines, start - 1, label);
      const endMarkerLine = findClosingMarker(lines, end, label);
      ranges.push({
        canonical: canonicalizeHookBlock(block),
        start,
        end,
        beginMarkerLine,
        endMarkerLine,
      });
    }
    current = null;
    currentNested = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const t = line.trim();
    if (t.startsWith("[[") && t.endsWith("]]")) {
      const path = t.slice(2, -2).trim();
      const parentMatch = path.match(/^hooks\.([^.]+)$/);
      const nestedMatch = path.match(/^hooks\.([^.]+)\.hooks$/);
      if (parentMatch) {
        flush();
        current = {
          block: { event: parentMatch[1] ?? "", fields: [], nested: [] },
          start: i,
          lastStructural: i,
        };
      } else if (
        nestedMatch &&
        current !== null &&
        current.block.event === nestedMatch[1]
      ) {
        currentNested = [];
        current.block.nested.push(currentNested);
        current.lastStructural = i;
      } else {
        flush();
      }
      continue;
    }
    if (isHeader(line)) {
      flush();
      continue;
    }
    if (current === null) continue;
    const field = parseScalarField(line);
    if (!field) continue;
    (currentNested ?? current.block.fields).push(field);
    current.lastStructural = i;
  }
  flush();
  return ranges;
}

type HookMap = Record<string, JsonValue[]>;

function extractHooksMap(root: JsonObject): HookMap {
  if (!Object.hasOwn(root, "hooks") || !isJsonObject(root.hooks)) return {};
  const hooks: HookMap = {};
  for (const [event, value] of Object.entries(root.hooks)) {
    if (Array.isArray(value)) hooks[event] = value;
  }
  return hooks;
}

function hasHookArrays(root: JsonObject): boolean {
  return Object.keys(extractHooksMap(root)).length > 0;
}

function isHookArrayPath(path: SettingPath, rawSettings: JsonObject): boolean {
  return (
    path.length >= 2 &&
    path[0] === "hooks" &&
    Array.isArray(getValueAtPath(rawSettings, path.slice(0, 2)))
  );
}

// Only a marked range is removable: the last sync can record a canonical
// without agup ever having written or annotated that block (applyHookBlocks
// skips an already-present unmarked match), so canonical equality alone
// doesn't prove ownership. Returns the parsed hook entries actually removed so
// post-condition checks can verify no other existing hooks were lost.
function removeDroppedHookBlocks(
  lines: string[],
  previous: CodexFootprint,
  current: HookBlock[],
): HookMap {
  const currentCanonicals = new Set(current.map(canonicalizeHookBlock));
  const removable = new Set(
    previous.hookBlocks.filter((c) => !currentCanonicals.has(c)),
  );
  if (removable.size === 0) return {};

  const owned = hookBlockRanges(lines).filter(
    (r) => r.beginMarkerLine !== -1 && removable.has(r.canonical),
  );

  const removed: HookMap = {};
  const segments: [number, number][] = [];
  for (const r of owned) {
    const sliceText = `${lines.slice(r.start, r.end).join("\n")}\n`;
    const parsedSlice = parseRawCodexToml(sliceText, "codex config.toml");
    for (const [event, entries] of Object.entries(
      extractHooksMap(parsedSlice),
    )) {
      removed[event] = [...(removed[event] ?? []), ...entries];
    }
    segments.push([r.start, r.end]);
    segments.push([r.beginMarkerLine, r.beginMarkerLine + 1]);
    if (r.endMarkerLine !== -1)
      segments.push([r.endMarkerLine, r.endMarkerLine + 1]);
  }
  segments.sort((a, b) => b[0] - a[0]);
  for (const [start, end] of segments) lines.splice(start, end - start);
  return removed;
}

function isFootprintScalar(x: unknown): x is CodexFootprint["scalars"][number] {
  return (
    typeof x === "object" &&
    x !== null &&
    "tablePath" in x &&
    typeof x.tablePath === "string" &&
    "key" in x &&
    typeof x.key === "string" &&
    "valueText" in x &&
    typeof x.valueText === "string"
  );
}

// Narrow the opaque blob sync.ts hands back into a CodexFootprint. Anything
// that isn't a well-formed entry is dropped, so a malformed or absent
// footprint degrades to empty — the same fail-safe as a first sync, where
// there is nothing to remove.
function narrowFootprint(input: unknown): CodexFootprint {
  if (typeof input !== "object" || input === null)
    return { scalars: [], hookBlocks: [] };
  const scalarsRaw = "scalars" in input ? input.scalars : undefined;
  const hooksRaw = "hookBlocks" in input ? input.hookBlocks : undefined;
  return {
    scalars: Array.isArray(scalarsRaw)
      ? scalarsRaw.filter(isFootprintScalar)
      : [],
    hookBlocks: Array.isArray(hooksRaw)
      ? hooksRaw.filter((h): h is string => typeof h === "string")
      : [],
  };
}

// Rejects any [[array.of.tables]] in the canonical source that agup does not
// know how to deliver, so unsupported constructs never get silently dropped.
function validateSourceConstructs(sourceText: string): void {
  const { headers } = scanTomlDocument(sourceText.split("\n"));
  let activeHookEvent: string | null = null;
  for (const header of headers) {
    if (header.kind === "table") {
      if (!header.inArrayTable) activeHookEvent = null;
      continue;
    }
    const [first, second, third] = header.path;
    if (header.path.length === 2 && first === "hooks" && second !== undefined) {
      activeHookEvent = second;
      continue;
    }
    if (
      header.path.length === 3 &&
      first === "hooks" &&
      second === activeHookEvent &&
      third === "hooks"
    ) {
      continue;
    }
    throw new CodexConfigError(
      `Unsupported [[${formatTomlPath(header.path)}]] (line ${header.lineIndex + 1}) in Codex config.toml source.`,
    );
  }
}

function getValueAtPath(
  root: JsonObject,
  path: SettingPath,
): JsonValue | undefined {
  let current: JsonValue = root;
  for (const segment of path) {
    if (!isJsonObject(current)) return undefined;
    const next = valueAt(current, segment);
    if (next === undefined) return undefined;
    current = next;
  }
  return current;
}

function getNativeAtPath(
  root: Record<string, unknown>,
  path: SettingPath,
): unknown {
  let current: unknown = root;
  for (const segment of path) {
    if (
      typeof current !== "object" ||
      current === null ||
      Array.isArray(current) ||
      !Object.hasOwn(current, segment)
    ) {
      return undefined;
    }
    current = Reflect.get(current, segment);
  }
  return current;
}

type SourceValueMap = Map<string, { value: JsonValue; text: string }>;

function extractSourceValueTexts(
  sourceText: string,
  sourceRaw: JsonObject,
): SourceValueMap {
  const map: SourceValueMap = new Map();
  if (sourceText.trim() === "") return map;
  const lines = sourceText.replace(/\r\n/g, "\n").split("\n");
  const { entries } = scanTomlDocument(lines);
  for (const entry of entries) {
    if (entry.inArrayTable || isHookArrayPath(entry.fullPath, sourceRaw)) {
      continue;
    }
    const value = getValueAtPath(sourceRaw, entry.fullPath);
    if (value === undefined) continue;
    map.set(pathKey(entry.fullPath), {
      value,
      text: extractEntryValueText(lines, entry),
    });
  }
  return map;
}

function formatSettingValue(
  path: SettingPath,
  value: JsonValue,
  sourceValues: SourceValueMap,
): string {
  const raw = sourceValues.get(pathKey(path));
  if (raw !== undefined && isSameValue(raw.value, value)) {
    return raw.text;
  }
  return formatTomlValue(value);
}

type LeafSetting = { path: SettingPath; value: JsonValue };

function collectLeaves(
  obj: JsonObject,
  prefix: SettingPath = [],
): LeafSetting[] {
  const leaves: LeafSetting[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const path = [...prefix, key];
    if (isJsonObject(value) && isNonEmptyObject(value)) {
      leaves.push(...collectLeaves(value, path));
    } else {
      leaves.push({ path, value });
    }
  }
  return leaves;
}

function replaceEntryValue(
  lines: string[],
  entry: ScannedEntry,
  formattedValue: string,
  timestamp: string,
): void {
  const startLine = lines[entry.startLine] ?? "";
  const endLine = lines[entry.endLine] ?? "";
  const prefix = startLine.slice(0, entry.valueStartCol);
  const trailer = endLine.slice(entry.valueEndCol);
  const replacement = prefix + formattedValue + trailer;
  lines.splice(
    entry.startLine,
    entry.endLine - entry.startLine + 1,
    ...replacement.split("\n"),
  );
  if (matchLine(lines[entry.startLine - 1], MANAGED_TAG, "", false)) {
    lines[entry.startLine - 1] = marker(MANAGED_TAG, "", timestamp);
  } else {
    lines.splice(entry.startLine, 0, marker(MANAGED_TAG, "", timestamp));
  }
}

function removeEntryLines(lines: string[], entry: ScannedEntry): void {
  const deleteFrom = matchLine(
    lines[entry.startLine - 1],
    MANAGED_TAG,
    "",
    false,
  )
    ? entry.startLine - 1
    : entry.startLine;
  lines.splice(deleteFrom, entry.endLine - deleteFrom + 1);
}

function applySurgicalEdits(
  lines: string[],
  existingRaw: JsonObject,
  existingSettings: JsonObject,
  existingNative: Record<string, unknown>,
  sourceNative: Record<string, unknown>,
  sourceValues: SourceValueMap,
  settingsToWrite: JsonObject,
  timestamp: string,
): void {
  const { entries } = scanTomlDocument(lines);
  const editableEntries = entries.filter(
    (e) => !e.inArrayTable && !isHookArrayPath(e.fullPath, existingRaw),
  );
  // Process bottom-to-top so line splices never invalidate earlier indices.
  for (let i = editableEntries.length - 1; i >= 0; i--) {
    const entry = editableEntries[i];
    if (!entry) continue;
    const desired = getValueAtPath(settingsToWrite, entry.fullPath);
    const current = getValueAtPath(existingSettings, entry.fullPath);
    if (desired === undefined) {
      if (samePath(entry.fullPath, ["hooks"]) && hasHookArrays(existingRaw)) {
        continue;
      }
      removeEntryLines(lines, entry);
      continue;
    }
    const sourceEntry = sourceValues.get(pathKey(entry.fullPath));
    const nativeMatches =
      sourceEntry === undefined ||
      !isSameValue(sourceEntry.value, desired) ||
      isSameTomlValue(
        getNativeAtPath(existingNative, entry.fullPath),
        getNativeAtPath(sourceNative, entry.fullPath),
      );
    if (current !== undefined && isSameValue(current, desired) && nativeMatches)
      continue;
    if (
      isJsonObject(desired) &&
      isNonEmptyObject(desired) &&
      !entry.isInlineTable
    ) {
      removeEntryLines(lines, entry);
      continue;
    }
    replaceEntryValue(
      lines,
      entry,
      formatSettingValue(entry.fullPath, desired, sourceValues),
      timestamp,
    );
  }
}

function cleanupEmptyHeaders(
  lines: string[],
  existingRaw: JsonObject,
  settingsToWrite: JsonObject,
): void {
  const doc = scanTomlDocument(lines);
  const toRemove: number[] = [];
  for (const header of doc.headers) {
    if (header.kind !== "table" || header.inArrayTable) continue;
    const hasEntries = doc.entries.some(
      (e) => e.startLine > header.lineIndex && e.startLine < header.regionEnd,
    );
    if (hasEntries) continue;
    if (samePath(header.path, ["hooks"]) && hasHookArrays(existingRaw)) {
      continue;
    }
    if (!isJsonObject(getValueAtPath(settingsToWrite, header.path))) {
      toRemove.push(header.lineIndex);
    }
  }
  for (let i = toRemove.length - 1; i >= 0; i--) {
    const idx = toRemove[i];
    if (idx === undefined) continue;
    const deleteFrom = matchLine(lines[idx - 1], MANAGED_TAG, "", false)
      ? idx - 1
      : idx;
    lines.splice(deleteFrom, idx - deleteFrom + 1);
  }
}

// Insert after the region's last entry (or immediately after its header) so
// comments and `# agup:block-begin` markers belonging to the next header are
// never separated from it.
function insertAtRegionEnd(
  lines: string[],
  entries: readonly ScannedEntry[],
  start: number,
  end: number,
  newLines: string[],
): void {
  let insertAt = start;
  for (const entry of entries) {
    if (entry.startLine >= start && entry.endLine < end) {
      insertAt = entry.endLine + 1;
    }
  }
  lines.splice(insertAt, 0, ...newLines.flatMap((line) => line.split("\n")));
}

// TOML forbids defining a [a.b] header if an earlier region already created
// table `a.b` via dotted keys. When that happens, insert as a dotted key in
// that region instead of appending a conflicting header.
function findDottedParentRegion(
  doc: ScannedToml,
  targetTablePath: SettingPath,
): { tablePath: SettingPath; start: number; end: number } | null {
  for (const entry of doc.entries) {
    if (entry.inArrayTable || entry.keyPath.length < 2) continue;
    const definedTable = entry.fullPath.slice(0, -1);
    const matchesDottedTable =
      entry.tablePath.length < targetTablePath.length &&
      isPathPrefix(entry.tablePath, targetTablePath) &&
      (isPathPrefix(targetTablePath, definedTable) ||
        isPathPrefix(definedTable, targetTablePath));
    if (!matchesDottedTable) continue;
    if (entry.tablePath.length === 0) {
      const firstHeader = doc.headers[0]?.lineIndex ?? 0;
      return {
        tablePath: [],
        start: 0,
        end: doc.headers.length > 0 ? firstHeader : -1,
      };
    }
    const header = doc.headers.find(
      (h) => h.kind === "table" && samePath(h.path, entry.tablePath),
    );
    if (header) {
      return {
        tablePath: header.path,
        start: header.lineIndex + 1,
        end: header.regionEnd,
      };
    }
  }
  return null;
}

function insertOneLeaf(
  lines: string[],
  leaf: LeafSetting,
  sourceValues: SourceValueMap,
  timestamp: string,
): void {
  const { path, value } = leaf;
  if (isJsonObject(value)) {
    const last = lines[lines.length - 1] ?? "";
    if (lines.length > 0 && last.trim() !== "") lines.push("");
    lines.push(`[${formatTomlPath(path)}]`);
    return;
  }

  const doc = scanTomlDocument(lines);
  const tablePath = path.slice(0, -1);
  const key = path[path.length - 1] ?? "";
  const formattedValue = formatSettingValue(path, value, sourceValues);

  if (tablePath.length === 0) {
    const end = doc.headers[0]?.lineIndex ?? lines.length;
    insertAtRegionEnd(lines, doc.entries, 0, end, [
      marker(MANAGED_TAG, "", timestamp),
      `${formatTomlKeySegment(key)} = ${formattedValue}`,
    ]);
    return;
  }

  const existingHeader = doc.headers.find(
    (h) => h.kind === "table" && samePath(h.path, tablePath),
  );
  if (existingHeader) {
    insertAtRegionEnd(
      lines,
      doc.entries,
      existingHeader.lineIndex + 1,
      existingHeader.regionEnd,
      [
        marker(MANAGED_TAG, "", timestamp),
        `${formatTomlKeySegment(key)} = ${formattedValue}`,
      ],
    );
    return;
  }

  const dottedRegion = findDottedParentRegion(doc, tablePath);
  if (dottedRegion) {
    const relPath = path.slice(dottedRegion.tablePath.length);
    const end = dottedRegion.end === -1 ? lines.length : dottedRegion.end;
    insertAtRegionEnd(lines, doc.entries, dottedRegion.start, end, [
      marker(MANAGED_TAG, "", timestamp),
      `${formatTomlPath(relPath)} = ${formattedValue}`,
    ]);
    return;
  }

  const last = lines[lines.length - 1] ?? "";
  if (lines.length > 0 && last.trim() !== "") lines.push("");
  lines.push(
    `[${formatTomlPath(tablePath)}]`,
    marker(MANAGED_TAG, "", timestamp),
    ...`${formatTomlKeySegment(key)} = ${formattedValue}`.split("\n"),
  );
}

function insertMissingSettings(
  lines: string[],
  settingsToWrite: JsonObject,
  sourceValues: SourceValueMap,
  timestamp: string,
): void {
  const currentText = lines.join("\n");
  // Trailing newline prevents a bare CR at EOF on CRLF files from failing parse.
  const currentSettings =
    currentText.trim() === ""
      ? {}
      : parseCodexToml(`${currentText}\n`, "codex config.toml");

  for (const leaf of collectLeaves(settingsToWrite)) {
    const existing = getValueAtPath(currentSettings, leaf.path);
    if (existing !== undefined && isSameValue(existing, leaf.value)) continue;
    insertOneLeaf(lines, leaf, sourceValues, timestamp);
  }
}

function subtractHookMap(all: HookMap, removed: HookMap): HookMap {
  const remaining: HookMap = {};
  for (const [event, entries] of Object.entries(all)) {
    const toDrop = [...(removed[event] ?? [])];
    const kept: JsonValue[] = [];
    for (const entry of entries) {
      const idx = toDrop.findIndex((item) => isSameValue(item, entry));
      if (idx !== -1) {
        toDrop.splice(idx, 1);
      } else {
        kept.push(entry);
      }
    }
    if (kept.length > 0) remaining[event] = kept;
  }
  return remaining;
}

function containsAllHooks(actual: HookMap, expected: HookMap): boolean {
  for (const [event, expectedEntries] of Object.entries(expected)) {
    const pool = [...(actual[event] ?? [])];
    for (const expectedEntry of expectedEntries) {
      const idx = pool.findIndex((item) => isSameValue(item, expectedEntry));
      if (idx === -1) return false;
      pool.splice(idx, 1);
    }
  }
  return true;
}

function withoutEmptyHooks(obj: JsonObject): JsonObject {
  if (
    Object.hasOwn(obj, "hooks") &&
    isJsonObject(obj.hooks) &&
    !isNonEmptyObject(obj.hooks)
  ) {
    const copy = { ...obj };
    delete copy.hooks;
    return copy;
  }
  return obj;
}

function verifyPostCondition(input: {
  content: string;
  settingsToWrite: JsonObject;
  sourceRaw: JsonObject;
  sourceNative: Record<string, unknown>;
  survivingExistingHooks: HookMap;
}): void {
  const {
    content,
    settingsToWrite,
    sourceRaw,
    sourceNative,
    survivingExistingHooks,
  } = input;

  let resultNative: Record<string, unknown>;
  let resultRaw: JsonObject;
  try {
    resultNative =
      content.trim() === ""
        ? {}
        : parseNativeCodexToml(content, "codex config.toml");
    resultRaw =
      content.trim() === ""
        ? {}
        : parseRawCodexToml(content, "codex config.toml");
  } catch {
    throw new CodexConfigError(
      "Generated Codex config.toml is not valid TOML.",
    );
  }

  if (
    !isSameValue(
      withoutEmptyHooks(stripHookArrays(resultRaw)),
      withoutEmptyHooks(settingsToWrite),
    )
  ) {
    throw new CodexConfigError(
      "Generated Codex config.toml does not match planned settings.",
    );
  }

  for (const leaf of collectLeaves(stripHookArrays(sourceRaw))) {
    const planned = getValueAtPath(settingsToWrite, leaf.path);
    if (planned === undefined || !isSameValue(planned, leaf.value)) continue;
    if (
      !isSameTomlValue(
        getNativeAtPath(resultNative, leaf.path),
        getNativeAtPath(sourceNative, leaf.path),
      )
    ) {
      throw new CodexConfigError(
        "Generated Codex config.toml did not preserve a source setting's TOML type.",
      );
    }
  }

  const resultHooks = extractHooksMap(resultRaw);
  const sourceHooks = extractHooksMap(sourceRaw);
  if (!containsAllHooks(resultHooks, sourceHooks)) {
    throw new CodexConfigError(
      "Generated Codex config.toml did not deliver all source hooks.",
    );
  }
  if (!containsAllHooks(resultHooks, survivingExistingHooks)) {
    throw new CodexConfigError(
      "Generated Codex config.toml lost an existing hook.",
    );
  }
}

export function applyCodexConfigPlan(input: {
  sourceText: string;
  existingText: string;
  settingsToWrite: JsonObject;
  previousHookBlocks: readonly string[];
  timestamp: string;
}): { content: string; hookBlocks: string[] } {
  const {
    sourceText,
    existingText,
    settingsToWrite,
    previousHookBlocks,
    timestamp,
  } = input;

  validateSourceConstructs(sourceText);

  const sourceRaw =
    sourceText.trim() === ""
      ? {}
      : parseRawCodexToml(sourceText, "codex config.toml");
  const sourceNative =
    sourceText.trim() === ""
      ? {}
      : parseNativeCodexToml(sourceText, "codex config.toml");
  const sourceValues = extractSourceValueTexts(sourceText, sourceRaw);

  const existingRaw =
    existingText.trim() === ""
      ? {}
      : parseRawCodexToml(existingText, "codex config.toml");
  const existingNative =
    existingText.trim() === ""
      ? {}
      : parseNativeCodexToml(existingText, "codex config.toml");
  const existingSettings = stripHookArrays(existingRaw);

  const hadTrailingNewline = existingText.endsWith("\n");
  const lines = existingText.length > 0 ? existingText.split("\n") : [];
  if (hadTrailingNewline) lines.pop();

  applySurgicalEdits(
    lines,
    existingRaw,
    existingSettings,
    existingNative,
    sourceNative,
    sourceValues,
    settingsToWrite,
    timestamp,
  );
  cleanupEmptyHeaders(lines, existingRaw, settingsToWrite);
  insertMissingSettings(lines, settingsToWrite, sourceValues, timestamp);

  const sourceHookBlocks = parseHookBlocks(sourceText);
  const removedHooks = removeDroppedHookBlocks(
    lines,
    { scalars: [], hookBlocks: [...previousHookBlocks] },
    sourceHookBlocks,
  );
  if (sourceHookBlocks.length > 0) {
    applyHookBlocks(
      lines,
      sourceHookBlocks,
      parseHookBlocks(lines.join("\n")),
      timestamp,
    );
  }

  const needsTrailingNewline =
    existingText.length === 0 ? lines.length > 0 : hadTrailingNewline;
  const content = lines.join("\n") + (needsTrailingNewline ? "\n" : "");
  verifyPostCondition({
    content,
    settingsToWrite,
    sourceRaw,
    sourceNative,
    survivingExistingHooks: subtractHookMap(
      extractHooksMap(existingRaw),
      removedHooks,
    ),
  });

  return {
    content,
    hookBlocks: sourceHookBlocks.map(canonicalizeHookBlock),
  };
}

export function mergeCodexConfig(
  source: string,
  existing: string,
  previousFootprint: unknown,
  timestamp: string,
): { content: string; footprint: CodexFootprint } {
  validateSourceConstructs(source);
  const previous = narrowFootprint(previousFootprint);
  const hadTrailingNewline = existing.endsWith("\n");
  const lines = existing.length > 0 ? existing.split("\n") : [];
  if (hadTrailingNewline) lines.pop();

  const managedEntries = parseManagedEntries(source);
  const sourceHookBlocks = parseHookBlocks(source);

  removeDroppedScalars(lines, previous, managedEntries);
  removeDroppedHookBlocks(lines, previous, sourceHookBlocks);

  for (const entry of managedEntries) {
    applyEntry(lines, entry, timestamp);
  }

  if (sourceHookBlocks.length > 0) {
    applyHookBlocks(
      lines,
      sourceHookBlocks,
      parseHookBlocks(lines.join("\n")),
      timestamp,
    );
  }

  const footprint: CodexFootprint = {
    scalars: managedEntries.map((e) => ({
      tablePath: e.tablePath,
      key: e.key,
      valueText: e.valueText,
    })),
    hookBlocks: sourceHookBlocks.map(canonicalizeHookBlock),
  };

  return {
    content: lines.join("\n") + (hadTrailingNewline ? "\n" : ""),
    footprint,
  };
}
