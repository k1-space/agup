import { parseCanonicalSubagent, targetMetadata } from "./subagent";
import type { EffortTarget } from "./effort";

export type CodexSubagentTransform = {
  content: string;
  effort: { target: EffortTarget; value: string } | null;
  warnings: string[];
  errors: string[];
};

type CodexFields = {
  name: string;
  description: string;
  developerInstructions: string;
  modelReasoningEffort: string | null;
  model: string | null;
  warnings: string[];
};

// Every frontmatter key transformCodexSubagent reads. Anything else on the
// source subagent has no Codex TOML field to land in and is dropped.
const RECOGNIZED_KEYS = new Set([
  "name",
  "description",
  "codex-effort",
  "effort",
  "codex-model",
  "model",
  "claude",
  "codex",
  "gemini",
]);

function firstString(source: { [key: string]: unknown }, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === "string" && value.length > 0) return value;
  }
  return null;
}

function firstTargetString(
  source: { [key: string]: unknown },
  target: { [key: string]: unknown },
  keys: readonly string[],
): string | null {
  return firstString(target, keys) ?? firstString(source, keys);
}

function parseFields(sourceMarkdown: string, slug: string): CodexFields & { errors: string[] } {
  const parsed = parseCanonicalSubagent(sourceMarkdown, slug);
  const source = parsed.frontmatter;
  const codex = targetMetadata(source, "codex");
  const warnings = Object.keys(source)
    .filter((key) => !RECOGNIZED_KEYS.has(key))
    .map(
      (key) =>
        `Codex subagent "${slug}": frontmatter field "${key}" is not supported by Codex and was dropped.`,
    );
  return {
    name: parsed.name ?? slug,
    description: parsed.description ?? "",
    developerInstructions: parsed.body,
    modelReasoningEffort: firstTargetString(source, codex, [
      "model_reasoning_effort",
      "codex-effort",
      "effort",
    ]),
    model:
      firstString(codex, ["model", "codex-model"]) ?? firstString(source, ["codex-model", "model"]),
    warnings,
    errors: parsed.errors,
  };
}

function escapeBasic(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

// TOML multi-line basic string: a newline right after the opening delimiter is
// trimmed by spec-compliant parsers, matching codex's own serializer layout.
function tripleQuoted(body: string): string {
  const escaped = body.replace(/\\/g, "\\\\").replace(/"""/g, '\\"\\"\\"');
  return `"""\n${escaped}"""`;
}

function serialize(fields: CodexFields): string {
  const lines = [
    `name = "${escapeBasic(fields.name)}"`,
    `description = "${escapeBasic(fields.description)}"`,
  ];
  if (fields.modelReasoningEffort !== null) {
    lines.push(`model_reasoning_effort = "${escapeBasic(fields.modelReasoningEffort)}"`);
  }
  if (fields.model !== null) {
    lines.push(`model = "${escapeBasic(fields.model)}"`);
  }
  lines.push(`developer_instructions = ${tripleQuoted(fields.developerInstructions)}`);
  return lines.join("\n") + "\n";
}

export function transformCodexSubagent(
  sourceMarkdown: string,
  slug: string,
): CodexSubagentTransform {
  const fields = parseFields(sourceMarkdown, slug);
  return {
    content: serialize(fields),
    effort:
      fields.modelReasoningEffort === null
        ? null
        : { target: "codex", value: fields.modelReasoningEffort },
    warnings: fields.warnings,
    errors: fields.errors,
  };
}
