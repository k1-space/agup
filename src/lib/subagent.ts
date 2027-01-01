import { splitFrontmatter } from "./rule";

export type SubagentFrontmatter = { [key: string]: unknown };
// Canonical subagents may also carry a `gemini` block. It is no target: every
// transform accepts the key and ignores it, without a warning.
export type SubagentTarget = "claude" | "codex" | "antigravity";

export type CanonicalSubagent = {
  name: string | null;
  description: string | null;
  body: string;
  frontmatter: SubagentFrontmatter;
  errors: string[];
};

function isFrontmatter(value: unknown): value is SubagentFrontmatter {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function targetMetadata(
  source: SubagentFrontmatter,
  target: SubagentTarget,
): SubagentFrontmatter {
  const scoped = source[target];
  return isFrontmatter(scoped) ? scoped : {};
}

export function parseCanonicalSubagent(
  sourceMarkdown: string,
  slug: string,
): CanonicalSubagent {
  const { frontmatter, body } = splitFrontmatter(sourceMarkdown);
  let parsed: unknown = {};
  const errors: string[] = [];
  if (frontmatter !== null) {
    try {
      parsed = Bun.YAML.parse(frontmatter);
    } catch (error) {
      errors.push(
        `subagent "${slug}": frontmatter is invalid YAML (${error instanceof Error ? error.message : String(error)}).`,
      );
    }
  }
  const source = isFrontmatter(parsed) ? parsed : {};
  const name =
    typeof source["name"] === "string" ? source["name"].trim() : null;
  const description =
    typeof source["description"] === "string"
      ? source["description"].trim()
      : null;
  if (name === null || !/^[a-z0-9-]+$/.test(name)) {
    errors.push(
      `subagent "${slug}": name is required and must contain lowercase letters, numbers, and hyphens only.`,
    );
  }
  if (description === null || description.length === 0) {
    errors.push(
      `subagent "${slug}": description is required and must not be empty.`,
    );
  }
  return { name, description, body, frontmatter: source, errors };
}
