export type RuleMeta = {
  name: string;
  description: string;
  globs: string[];
  agents: string[];
};

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/;

function parseStringField(yaml: string, key: string, fallback: string): string {
  const lineRe = new RegExp(`^${key}:\\s*(.+)$`, "m");
  const match = yaml.match(lineRe);
  if (!match || match[1] === undefined) return fallback;
  return match[1].trim();
}

function hasField(yaml: string, key: string): boolean {
  return new RegExp(`^${key}:`, "m").test(yaml);
}

function parseStringArrayField(yaml: string, key: string): string[] {
  const lineRe = new RegExp(`^${key}:\\s*(.+)$`, "m");
  const match = yaml.match(lineRe);
  if (!match || match[1] === undefined) return [];
  const raw = match[1].trim();
  const arrayMatch = raw.match(/^\[([^\]]*)\]$/);
  if (!arrayMatch || arrayMatch[1] === undefined) return [];
  return arrayMatch[1]
    .split(",")
    .map((s) => s.trim().replace(/^['"]|['"]$/g, ""))
    .filter((s) => s.length > 0);
}

export function parseRuleMeta(
  content: string,
  filenameStem = "",
): { meta: RuleMeta; body: string } {
  const fmMatch = content.match(FRONTMATTER_RE);
  if (!fmMatch || fmMatch[1] === undefined || fmMatch[2] === undefined) {
    return {
      meta: { name: filenameStem, description: "", globs: [], agents: [] },
      body: content,
    };
  }
  const yaml = fmMatch[1];
  const body = fmMatch[2];
  const meta: RuleMeta = {
    name: parseStringField(yaml, "name", filenameStem),
    description: parseStringField(yaml, "description", ""),
    globs: parseStringArrayField(yaml, "globs"),
    // `providers:` is a deprecated alias for `agents:` (ADR 0002); canonical
    // `agents:` wins, falling back to `providers:` only when `agents:` is absent.
    agents: hasField(yaml, "agents")
      ? parseStringArrayField(yaml, "agents")
      : parseStringArrayField(yaml, "providers"),
  };
  return { meta, body };
}
