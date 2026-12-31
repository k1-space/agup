import { parseCanonicalSubagent, targetMetadata } from "./subagent";

type Validator = (value: unknown) => boolean;

const isSlug: Validator = (v) =>
  typeof v === "string" && /^[a-z0-9-_]+$/.test(v);
const isNonEmptyString: Validator = (v) =>
  typeof v === "string" && v.trim().length > 0;
const isBoolean: Validator = (v) => typeof v === "boolean";
const isModel: Validator = (v) => typeof v === "string" && v.trim().length > 0;
const isTemperature: Validator = (v) =>
  typeof v === "number" && v >= 0 && v <= 2;
const isPositiveInteger: Validator = (v) =>
  typeof v === "number" && Number.isInteger(v) && v > 0;
const isTools: Validator = (v) =>
  Array.isArray(v) && v.every((item) => typeof item === "string");
const isMapping: Validator = (v) =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isPolicy: Validator = (v) => isNonEmptyString(v) || isMapping(v);

const ALLOWLIST: readonly { key: string; valid: Validator }[] = [
  { key: "name", valid: isSlug },
  { key: "description", valid: isNonEmptyString },
  { key: "mainAgent", valid: isBoolean },
  { key: "subagent", valid: isBoolean },
  { key: "hidden", valid: isBoolean },
  { key: "inheritMcp", valid: isBoolean },
  { key: "commandExecutionPolicy", valid: isPolicy },
  { key: "kind", valid: isNonEmptyString },
  { key: "display_name", valid: isNonEmptyString },
  { key: "tools", valid: isTools },
  { key: "model", valid: isModel },
  { key: "temperature", valid: isTemperature },
  { key: "max_turns", valid: isPositiveInteger },
  { key: "timeout_mins", valid: isPositiveInteger },
  { key: "mcpServers", valid: isMapping },
  { key: "mcp_servers", valid: isMapping },
];

export type AntigravitySubagentTransform = {
  content: string;
  warnings: string[];
};

export function transformAntigravitySubagent(
  sourceMarkdown: string,
  slug: string,
  parsed = parseCanonicalSubagent(sourceMarkdown, slug),
): AntigravitySubagentTransform {
  const source = parsed.frontmatter;
  const antigravity = targetMetadata(source, "antigravity");

  const allowedKeys = new Set(ALLOWLIST.map((entry) => entry.key));
  const warnings: string[] = [];
  const reduced: Record<string, unknown> = {};

  for (const { key, valid } of ALLOWLIST) {
    const value = antigravity[key] ?? source[key];
    if (value === undefined) continue;
    if (valid(value)) {
      reduced[key] = value;
    } else {
      warnings.push(
        `Antigravity subagent "${slug}": frontmatter field "${key}" has an invalid value and was dropped.`,
      );
    }
  }

  for (const key of Object.keys(source)) {
    if (
      !allowedKeys.has(key) &&
      !["claude", "codex", "gemini", "antigravity"].includes(key)
    ) {
      warnings.push(
        `Antigravity subagent "${slug}": frontmatter field "${key}" is not supported by Antigravity and was dropped.`,
      );
    }
  }

  for (const key of Object.keys(antigravity)) {
    if (!allowedKeys.has(key)) {
      warnings.push(
        `Antigravity subagent "${slug}": target field "${key}" is not supported by Antigravity and was dropped.`,
      );
    }
  }

  const yamlBlock =
    Object.keys(reduced).length === 0
      ? ""
      : `${Bun.YAML.stringify(reduced, null, 2)}\n`;
  return { content: `---\n${yamlBlock}---\n${parsed.body}`, warnings };
}
