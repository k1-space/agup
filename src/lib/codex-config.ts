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
// The target is never re-serialized: it is treated as an array of text lines,
// only managed lines are edited or inserted, so comments, blank lines, key
// order, and every unmanaged/unknown construct (including arrays-of-tables)
// stay byte-identical.

type ManagedEntry = { tablePath: string; key: string; valueText: string };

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
    const m = line.match(/^\s*([A-Za-z0-9_-]+)\s*=(.*)$/);
    if (!m) continue;
    const key = m[1] ?? "";
    const afterEq = m[2] ?? "";
    const ws = afterEq.match(/^\s*/)?.[0] ?? "";
    const rest = afterEq.slice(ws.length);
    const valueText = rest.slice(0, valueSpanLength(rest));
    entries.push({ tablePath: current, key, valueText });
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

function applyEntry(lines: string[], entry: ManagedEntry): void {
  const { tablePath, key, valueText } = entry;
  const headerIdx = tablePath === "" ? -1 : findHeaderIndex(lines, tablePath);

  if (tablePath !== "" && headerIdx === -1) {
    // Case 3: table absent — append header + key at EOF.
    const last = lines[lines.length - 1] ?? "";
    if (lines.length > 0 && last.trim() !== "") lines.push("");
    lines.push(`[${tablePath}]`);
    lines.push(`${key} = ${valueText}`);
    return;
  }

  const start = tablePath === "" ? 0 : headerIdx + 1;
  const end = regionEnd(lines, start);
  const re = keyLineRegex(key);
  for (let i = start; i < end; i++) {
    const line = lines[i] ?? "";
    if (re.test(line)) {
      lines[i] = replaceValue(line, valueText); // Case 1: replace in place.
      return;
    }
  }

  // Case 2: table exists, key absent — insert after the region's last content line.
  let insertAt = start;
  for (let i = start; i < end; i++) {
    if ((lines[i] ?? "").trim() !== "") insertAt = i + 1;
  }
  lines.splice(insertAt, 0, `${key} = ${valueText}`);
}

export function mergeCodexConfig(source: string, existing: string): string {
  const hadTrailingNewline = existing.endsWith("\n");
  const lines = existing.length > 0 ? existing.split("\n") : [];
  if (hadTrailingNewline) lines.pop();

  for (const entry of parseManagedEntries(source)) {
    applyEntry(lines, entry);
  }

  return lines.join("\n") + (hadTrailingNewline ? "\n" : "");
}
