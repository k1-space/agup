export const SENTINEL = "<!-- agup:composed -->";
export const BLOCK_BEGIN = "agup:block-begin";
export const BLOCK_END = "agup:block-end";

function provenance(path: string): string {
  return `<!-- agup:provenance ${path} -->`;
}

export function composeInstructions(
  base: string,
  basePath: string,
  extension: { content: string; path: string } | null,
  absoluteRulePaths: string[],
): string {
  const parts: string[] = [SENTINEL];

  parts.push(provenance(basePath));
  if (base.length > 0) parts.push(base);

  if (extension !== null) {
    parts.push(provenance(extension.path));
    parts.push(extension.content);
  }

  for (const p of absoluteRulePaths) parts.push(`@${p}`);

  return parts.join("\n");
}
