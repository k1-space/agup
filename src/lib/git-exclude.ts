import { existsSync, readFileSync, writeFileSync, mkdirSync, lstatSync } from "fs";
import { join, dirname, resolve } from "path";

function resolveGitDir(projectRoot: string): string {
  const gitPath = join(projectRoot, ".git");
  const stat = lstatSync(gitPath);
  if (stat.isFile()) {
    const contents = readFileSync(gitPath, "utf8").trim();
    const match = contents.match(/^gitdir:\s*(.+)$/);
    if (match?.[1]) return resolve(projectRoot, match[1].trim());
  }
  return gitPath;
}

export function ensureGitExclude(projectRoot: string, pattern: string): boolean {
  const excludePath = join(resolveGitDir(projectRoot), "info", "exclude");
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
