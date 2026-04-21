import { existsSync, readFileSync, writeFileSync, mkdirSync } from "fs";
import { join, dirname } from "path";

export function ensureGitExclude(projectRoot: string, pattern: string): boolean {
  const excludePath = join(projectRoot, ".git", "info", "exclude");
  const existing = existsSync(excludePath) ? readFileSync(excludePath, "utf8") : "";
  const lines = existing.split("\n");
  if (lines.some((l) => l.trim() === pattern)) return false;
  mkdirSync(dirname(excludePath), { recursive: true });
  const appended =
    existing.endsWith("\n") || existing === ""
      ? existing + pattern + "\n"
      : existing + "\n" + pattern + "\n";
  writeFileSync(excludePath, appended, "utf8");
  return true;
}
