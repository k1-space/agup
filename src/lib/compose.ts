import type { RuleMeta } from "./rule";

export const SENTINEL = "<!-- agup:composed -->";
export const BLOCK_BEGIN = "agup:block-begin";
export const BLOCK_END = "agup:block-end";

export type RuleInput = {
  meta: RuleMeta;
  body: string;
  absolutePath: string;
};

function provenance(path: string): string {
  return `<!-- agup:provenance ${path} -->`;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function inlineBlock(rule: RuleInput): string {
  const { meta, body } = rule;
  const heading = `### ${capitalize(meta.name)}`;
  const lines: string[] = [`<!-- ${BLOCK_BEGIN} ${meta.name} -->`, heading];
  if (meta.globs.length > 0) {
    lines.push(`> Applies to: ${meta.globs.join(", ")}`);
  }
  lines.push(body);
  lines.push(`<!-- ${BLOCK_END} ${meta.name} -->`);
  return lines.join("\n");
}

export function composeInstructions(
  base: string,
  basePath: string,
  extension: { content: string; path: string } | null,
  rules: RuleInput[],
  strategy: "reference" | "inline",
): string {
  const parts: string[] = [SENTINEL];

  parts.push(provenance(basePath));
  if (base.length > 0) parts.push(base);

  if (extension !== null) {
    parts.push(provenance(extension.path));
    parts.push(extension.content);
  }

  for (const rule of rules) {
    if (strategy === "reference") {
      parts.push(`@${rule.absolutePath}`);
    } else {
      parts.push(inlineBlock(rule));
    }
  }

  return parts.join("\n");
}
