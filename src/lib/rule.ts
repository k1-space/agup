export type RuleMeta = {
  name: string;
  description: string;
  globs: string[];
  agents: string[];
};

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/;

export function splitFrontmatter(content: string): {
  frontmatter: string | null;
  body: string;
} {
  const match = content.match(FRONTMATTER_RE);
  if (!match || match[1] === undefined || match[2] === undefined) {
    return { frontmatter: null, body: content };
  }
  return { frontmatter: match[1], body: match[2] };
}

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
  const { frontmatter, body } = splitFrontmatter(content);
  if (frontmatter === null) {
    return {
      meta: { name: filenameStem, description: "", globs: [], agents: [] },
      body,
    };
  }
  const yaml = frontmatter;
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
