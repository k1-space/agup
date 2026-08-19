import { parseCanonicalSubagent, targetMetadata } from "./subagent";

type ClaudeTransform = { content: string; warnings: string[] };

const FIELDS = [
  "tools",
  "disallowedTools",
  "model",
  "permissionMode",
  "maxTurns",
  "skills",
  "mcpServers",
  "hooks",
  "memory",
  "background",
  "isolation",
  "color",
  "initialPrompt",
  "effort",
] as const;

export function transformClaudeSubagent(
  sourceMarkdown: string,
  slug: string,
  parsed = parseCanonicalSubagent(sourceMarkdown, slug),
): ClaudeTransform {
  const source = parsed.frontmatter;
  const claude = targetMetadata(source, "claude");
  if (
    !("claude" in source) &&
    !("codex" in source) &&
    !("gemini" in source) &&
    !("antigravity" in source)
  ) {
    // Without any target scope, the canonical frontmatter is already Claude's native format;
    // nothing is dropped, so unsupported-field warnings would be misleading.
    return { content: sourceMarkdown, warnings: [] };
  }

  const reduced: Record<string, unknown> = {
    name: parsed.name,
    description: parsed.description,
  };
  for (const key of FIELDS) {
    const value = claude[key] ?? source[key];
    if (value !== undefined) reduced[key] = value;
  }
  const supported = new Set<string>([
    "name",
    "description",
    ...FIELDS,
    "claude",
    "codex",
    "gemini",
    "antigravity",
  ]);
  const supportedFields = new Set<string>(FIELDS);
  const warnings = Object.keys(source)
    .filter((key) => !supported.has(key))
    .map(
      (key) =>
        `Claude subagent "${parsed.name ?? slug}": frontmatter field "${key}" is not supported by Claude and was dropped.`,
    );
  for (const key of Object.keys(claude)) {
    if (!supportedFields.has(key)) {
      warnings.push(
        `Claude subagent "${parsed.name ?? slug}": target field "${key}" is not supported by Claude and was dropped.`,
      );
    }
  }
  const yaml = Bun.YAML.stringify(reduced, null, 2);
  return { content: `---\n${yaml}\n---\n${parsed.body}`, warnings };
}
