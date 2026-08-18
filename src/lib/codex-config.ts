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

function matchLine(line: string | undefined, tag: string, label: string, exact: boolean): boolean {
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
    entries.push({ tablePath: current, key: field.key, valueText: field.valueText });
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

function applyEntry(lines: string[], entry: ManagedEntry, timestamp: string): void {
  const { tablePath, key, valueText } = entry;
  const headerIdx = tablePath === "" ? -1 : findHeaderIndex(lines, tablePath);

  if (tablePath !== "" && headerIdx === -1) {
    // Case 3: table absent — append header + key at EOF.
    const last = lines[lines.length - 1] ?? "";
    if (lines.length > 0 && last.trim() !== "") lines.push("");
    lines.push(`[${tablePath}]`, marker(MANAGED_TAG, "", timestamp), `${key} = ${valueText}`);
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
  lines.splice(insertAt, 0, marker(MANAGED_TAG, "", timestamp), `${key} = ${valueText}`);
}

type HookBlock = { event: string; fields: ScalarField[]; nested: ScalarField[][] };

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
      } else if (nestedMatch && currentBlock && currentBlock.event === nestedMatch[1]) {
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
function tableRegion(lines: string[], tablePath: string): [number, number] | null {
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
  const currentAddresses = new Set(current.map((e) => `${e.tablePath}\n${e.key}`));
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
        const deleteFrom = matchLine(lines[i - 1], MANAGED_TAG, "", false) ? i - 1 : i;
        lines.splice(deleteFrom, i - deleteFrom + 1);
      }
      break;
    }
  }
}

// Scans forward from a block's last structural line for its paired
// `agup:block-end` marker, tolerating intervening blank lines or user
// comments the block-begin/content scan never claims. Stops (no match) at the
// next header or array-of-tables entry, so an unrelated block's content is
// never mistaken for this block's closing marker.
function findClosingMarker(lines: string[], from: number, label: string): number {
  for (let i = from; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (matchLine(line, BLOCK_END, label, true)) return i;
    const t = line.trim();
    if (isHeader(line) || (t.startsWith("[[") && t.endsWith("]]"))) return -1;
  }
  return -1;
}

type HookBlockRange = {
  canonical: string;
  start: number;
  end: number;
  endMarkerLine: number;
  marked: boolean;
};

// Line range of each `[[hooks.<Event>]]` block (its nested
// `[[hooks.<Event>.hooks]]` sub-entries included), paired with its canonical
// string. `end` is exclusive and stops just past the block's LAST structural
// line — its own header, a scalar field, or a nested header of the same event.
// An internal blank between two sub-blocks is swept in because the following
// nested header pulls `end` past it (as applyEntry's insert scan does for
// scalars); a trailing blank or comment is never structural, so adjacent user
// content up to the next header is left in place, never deleted with the block.
// `marked` records whether a `block-begin` annotation precedes the block, so
// removal can prefer an agup-authored block over a structurally identical
// hand-added one. `endMarkerLine` locates the paired `block-end` even when
// user content separates it from the block's last structural line.
function hookBlockRanges(lines: string[]): HookBlockRange[] {
  const ranges: HookBlockRange[] = [];
  let current: { block: HookBlock; start: number; lastStructural: number } | null = null;
  let currentNested: ScalarField[] | null = null;

  const flush = (): void => {
    if (current !== null) {
      const { block, start, lastStructural } = current;
      const label = `hooks.${block.event}`;
      const marked = matchLine(lines[start - 1], BLOCK_BEGIN, label, false);
      const rangeStart = marked ? start - 1 : start;
      const end = lastStructural + 1;
      const endMarkerLine = findClosingMarker(lines, end, label);
      ranges.push({
        canonical: canonicalizeHookBlock(block),
        start: rangeStart,
        end,
        endMarkerLine,
        marked,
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
      } else if (nestedMatch && current !== null && current.block.event === nestedMatch[1]) {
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

// Remove a hook block only when its canonical was in the previous footprint,
// is gone from the current source, AND a target block matches that canonical
// verbatim. An edited canonical is a removal of the old plus a fresh append,
// so the target never accumulates duplicate blocks for one event.
//
// A canonical string alone can't distinguish agup's own block from a
// hand-added block a user happened to write identically: deleting on
// canonical match alone would take the user's block down with it. Marked
// ranges (an agup:block-begin precedes them) are always the removal target;
// an unmarked range is removed only as a legacy fallback, when no marked
// range exists for that canonical — a footprint written before this markup
// existed, where the target block predates it too.
function removeDroppedHookBlocks(
  lines: string[],
  previous: CodexFootprint,
  current: HookBlock[],
): void {
  const currentCanonicals = new Set(current.map(canonicalizeHookBlock));
  const removable = new Set(previous.hookBlocks.filter((c) => !currentCanonicals.has(c)));
  if (removable.size === 0) return;

  const candidates = hookBlockRanges(lines).filter((r) => removable.has(r.canonical));
  const marked = candidates.filter((r) => r.marked);
  const markedCanonicals = new Set(marked.map((r) => r.canonical));
  const legacy = candidates.filter((r) => !r.marked && !markedCanonicals.has(r.canonical));

  const segments: [number, number][] = [];
  for (const r of [...marked, ...legacy]) {
    segments.push([r.start, r.end]);
    if (r.endMarkerLine !== -1) segments.push([r.endMarkerLine, r.endMarkerLine + 1]);
  }
  segments.sort((a, b) => b[0] - a[0]);
  for (const [start, end] of segments) lines.splice(start, end - start);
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
  if (typeof input !== "object" || input === null) return { scalars: [], hookBlocks: [] };
  const scalarsRaw = "scalars" in input ? input.scalars : undefined;
  const hooksRaw = "hookBlocks" in input ? input.hookBlocks : undefined;
  return {
    scalars: Array.isArray(scalarsRaw) ? scalarsRaw.filter(isFootprintScalar) : [],
    hookBlocks: Array.isArray(hooksRaw)
      ? hooksRaw.filter((h): h is string => typeof h === "string")
      : [],
  };
}

export function mergeCodexConfig(
  source: string,
  existing: string,
  previousFootprint: unknown,
  timestamp: string,
): { content: string; footprint: CodexFootprint } {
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
    applyHookBlocks(lines, sourceHookBlocks, parseHookBlocks(lines.join("\n")), timestamp);
  }

  const footprint: CodexFootprint = {
    scalars: managedEntries.map((e) => ({
      tablePath: e.tablePath,
      key: e.key,
      valueText: e.valueText,
    })),
    hookBlocks: sourceHookBlocks.map(canonicalizeHookBlock),
  };

  return { content: lines.join("\n") + (hadTrailingNewline ? "\n" : ""), footprint };
}
