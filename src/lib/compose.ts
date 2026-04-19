const SENTINEL = "# agup: composed";

export function composeInstructions(
  base: string,
  extension: string | null,
  absoluteRulePaths: string[],
): string {
  const parts: string[] = [SENTINEL];

  if (base.length > 0) parts.push(base);
  if (extension !== null) parts.push(extension);
  for (const p of absoluteRulePaths) parts.push(`@${p}`);

  return parts.join("\n");
}
