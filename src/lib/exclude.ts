import { readFileSync, writeFileSync, existsSync } from "fs";

export class ExcludeFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExcludeFormatError";
  }
}

function beginMarker(slug: string): string {
  return `# agup begin ${slug}`;
}

function endMarker(slug: string): string {
  return `# agup end ${slug}`;
}

export function hasExcludeBlock(excludePath: string, slug: string): boolean {
  if (!existsSync(excludePath)) return false;
  return readFileSync(excludePath, "utf8").includes(beginMarker(slug));
}

export function appendExcludeBlock(excludePath: string, slug: string, entries: string[]): void {
  const existing = existsSync(excludePath) ? readFileSync(excludePath, "utf8") : "";
  if (existing.includes(beginMarker(slug))) return;
  const block = [beginMarker(slug), ...entries, endMarker(slug), ""].join("\n");
  writeFileSync(
    excludePath,
    existing.endsWith("\n") || existing === "" ? existing + block : existing + "\n" + block,
  );
}

export function removeExcludeBlock(excludePath: string, slug: string): void {
  if (!existsSync(excludePath)) return;
  const content = readFileSync(excludePath, "utf8");
  const begin = beginMarker(slug);
  const end = endMarker(slug);
  const startIdx = content.indexOf(begin);
  if (startIdx === -1) return;
  const endIdx = content.indexOf(end, startIdx);
  if (endIdx === -1)
    throw new ExcludeFormatError(`found '${begin}' but missing '${end}' in ${excludePath}`);
  const before = content.slice(0, startIdx);
  const after = content.slice(endIdx + end.length).replace(/^\n/, "");
  writeFileSync(excludePath, before + after);
}
