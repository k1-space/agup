import { splitFrontmatter } from "./rule";

type Validator = (value: unknown) => boolean;

const isSlug: Validator = (v) => typeof v === "string" && /^[a-z0-9-_]+$/.test(v);
const isNonEmptyString: Validator = (v) => typeof v === "string" && v.trim().length > 0;
const isString: Validator = (v) => typeof v === "string";
const isNumber: Validator = (v) => typeof v === "number";
const isArray: Validator = (v) => Array.isArray(v);
const isMapping: Validator = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

// Gemini validates subagent frontmatter with a strict Zod schema that rejects
// the whole file on any unrecognized key, missing description, or wrong type.
// Materialization must therefore reduce to exactly this allowlist, in order.
const ALLOWLIST: readonly { key: string; valid: Validator }[] = [
  { key: "name", valid: isSlug },
  { key: "description", valid: isNonEmptyString },
  { key: "kind", valid: isNonEmptyString },
  { key: "tools", valid: isArray },
  { key: "model", valid: isString },
  { key: "temperature", valid: isNumber },
  { key: "max_turns", valid: isNumber },
  { key: "timeout_mins", valid: isNumber },
  { key: "display_name", valid: isString },
  { key: "mcp_servers", valid: isMapping },
];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export type GeminiSubagentTransform = { content: string; warnings: string[] };

export function transformGeminiSubagent(
  sourceMarkdown: string,
  slug: string,
): GeminiSubagentTransform {
  const { frontmatter, body } = splitFrontmatter(sourceMarkdown);
  const parsed: unknown = frontmatter === null ? {} : Bun.YAML.parse(frontmatter);
  const source = isRecord(parsed) ? parsed : {};

  const allowedKeys = new Set(ALLOWLIST.map((entry) => entry.key));
  const warnings: string[] = [];
  const reduced: Record<string, unknown> = {};
  for (const { key, valid } of ALLOWLIST) {
    const value = source[key];
    if (value === undefined) continue;
    if (valid(value)) {
      reduced[key] = value;
    } else {
      warnings.push(
        `Gemini subagent "${slug}": frontmatter field "${key}" has an invalid value and was dropped.`,
      );
    }
  }
  for (const key of Object.keys(source)) {
    if (!allowedKeys.has(key)) {
      warnings.push(
        `Gemini subagent "${slug}": frontmatter field "${key}" is not supported by Gemini and was dropped.`,
      );
    }
  }

  const yamlBlock =
    Object.keys(reduced).length === 0 ? "" : `${Bun.YAML.stringify(reduced, null, 2)}\n`;
  return { content: `---\n${yamlBlock}---\n${body}`, warnings };
}
