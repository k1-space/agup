// Surgical, format-preserving application of a settings sync plan and
// `[[hooks.<Event>]]` blocks onto Codex's config.toml.
//
// The target is never re-serialized: it is treated as an array of text lines,
// and only changed/added/removed lines or hook blocks are edited, so comments,
// blank lines, key order, and untouched constructs (including foreign
// `[[skills.config]]`) stay byte-identical.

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

type ScalarField = { key: string; valueText: string };

function isHeader(line: string): boolean {
  const t = line.trim();
  return t.startsWith("[") && t.endsWith("]");
}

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

function valueSpanLength(s: string): number {
  const first = s[0];
  if (first === '"' || first === "'") return stringSpanLength(s);
  const bare = s.match(/^[^\s#]+/);
  return bare ? bare[0].length : 0;
}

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

type HookBlock = {
  event: string;
  fields: ScalarField[];
  nested: ScalarField[][];
};

// Extracts `[[hooks.<Event>]]` blocks (with nested `[[hooks.<Event>.hooks]]`
// sub-entries) from TOML text. Any other array-of-tables header — foreign, or
// a nested hooks header that doesn't follow its own parent — ends hook
// tracking until the next `[[hooks.<Event>]]` header, leaving that content
// untouched by this parse.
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
  previousHookBlocks: readonly string[],
  current: HookBlock[],
): HookMap {
  const currentCanonicals = new Set(current.map(canonicalizeHookBlock));
  const removable = new Set(
    previousHookBlocks.filter((c) => !currentCanonicals.has(c)),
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
    previousHookBlocks,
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
