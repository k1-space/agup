import { parseCanonicalSubagent, targetMetadata } from "./subagent";
import type { EffortTarget } from "./effort";

export type CodexSubagentTransform = {
  content: string;
  effort: { target: EffortTarget; value: string } | null;
  warnings: string[];
};

type CodexFields = {
  name: string;
  description: string;
  developerInstructions: string;
  modelReasoningEffort: string | null;
  model: string | null;
  warnings: string[];
};

type CodexValueKey =
  | "model_reasoning_effort"
  | "codex-effort"
  | "effort"
  | "model"
  | "codex-model";

type CodexValueSource = Partial<Record<CodexValueKey, unknown>>;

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
  "antigravity",
  "model_reasoning_effort",
]);

const SUPPORTED_SCOPED_KEYS = new Set<string>([
  "model_reasoning_effort",
  "codex-effort",
  "effort",
  "model",
  "codex-model",
]);

function firstString(
  source: CodexValueSource,
  keys: readonly CodexValueKey[],
): string | null {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === "string" && value.length > 0) return value;
  }
  return null;
}

function firstTargetString(
  source: CodexValueSource,
  target: CodexValueSource,
  keys: readonly CodexValueKey[],
): string | null {
  return firstString(target, keys) ?? firstString(source, keys);
}

function parseFields(
  sourceMarkdown: string,
  slug: string,
  parsed = parseCanonicalSubagent(sourceMarkdown, slug),
): CodexFields {
  const source = parsed.frontmatter;
  const scoped = targetMetadata(source, "codex");
  const shared: CodexValueSource = {
    effort: source.effort,
    "codex-effort": source["codex-effort"],
    model_reasoning_effort: source.model_reasoning_effort,
    model: source.model,
    "codex-model": source["codex-model"],
  };
  const codex: CodexValueSource = {
    effort: scoped.effort,
    "codex-effort": scoped["codex-effort"],
    model_reasoning_effort: scoped.model_reasoning_effort,
    model: scoped.model,
    "codex-model": scoped["codex-model"],
  };
  const warnings = Object.keys(source)
    .filter((key) => !RECOGNIZED_KEYS.has(key))
    .map(
      (key) =>
        `Codex subagent "${slug}": frontmatter field "${key}" is not supported by Codex and was dropped.`,
    );
  for (const key of Object.keys(scoped)) {
    if (!SUPPORTED_SCOPED_KEYS.has(key)) {
      warnings.push(
        `Codex subagent "${slug}": target field "${key}" is not supported by Codex and was dropped.`,
      );
    }
  }
  return {
    name: parsed.name ?? slug,
    description: parsed.description ?? "",
    developerInstructions: parsed.body,
    modelReasoningEffort: firstTargetString(shared, codex, [
      "model_reasoning_effort",
      "codex-effort",
      "effort",
    ]),
    model:
      firstString(codex, ["model", "codex-model"]) ??
      firstString(shared, ["codex-model", "model"]),
    warnings,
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
    lines.push(
      `model_reasoning_effort = "${escapeBasic(fields.modelReasoningEffort)}"`,
    );
  }
  if (fields.model !== null) {
    lines.push(`model = "${escapeBasic(fields.model)}"`);
  }
  lines.push(
    `developer_instructions = ${tripleQuoted(fields.developerInstructions)}`,
  );
  return lines.join("\n") + "\n";
}

export function transformCodexSubagent(
  sourceMarkdown: string,
  slug: string,
  parsed = parseCanonicalSubagent(sourceMarkdown, slug),
): CodexSubagentTransform {
  const fields = parseFields(sourceMarkdown, slug, parsed);
  return {
    content: serialize(fields),
    effort:
      fields.modelReasoningEffort === null
        ? null
        : { target: "codex", value: fields.modelReasoningEffort },
    warnings: fields.warnings,
  };
}
