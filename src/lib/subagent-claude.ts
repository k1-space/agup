import { parseCanonicalSubagent, targetMetadata } from "./subagent";

type ClaudeTransform = { content: string; warnings: string[]; errors: string[] };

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

export function transformClaudeSubagent(sourceMarkdown: string, slug: string): ClaudeTransform {
  const parsed = parseCanonicalSubagent(sourceMarkdown, slug);
  const source = parsed.frontmatter;
  const claude = targetMetadata(source, "claude");
  if (!source["claude"] && !source["codex"] && !source["gemini"]) {
    return { content: sourceMarkdown, warnings: [], errors: parsed.errors };
  }

  const reduced: { [key: string]: unknown } = {
    name: parsed.name,
    description: parsed.description,
  };
  for (const key of FIELDS) {
    const value = claude[key] ?? source[key];
    if (value !== undefined) reduced[key] = value;
  }
  const yaml = Bun.YAML.stringify(reduced, null, 2);
  return { content: `---\n${yaml}---\n${parsed.body}`, warnings: [], errors: parsed.errors };
}
