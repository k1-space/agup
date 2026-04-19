import {
  existsSync,
  readFileSync,
  rmSync,
  lstatSync,
  copyFileSync,
  mkdirSync,
  readdirSync,
} from "fs";
import { join, dirname } from "path";
import { removeExcludeBlock } from "./exclude";
import { readManifest, writeManifest } from "./manifest";
import { pathToSlug } from "./slug";

type JsonObjectWithComment = { "//": unknown };

function hasCommentKey(v: unknown): v is JsonObjectWithComment {
  return typeof v === "object" && v !== null && "//" in v;
}

export type CleanConfig = {
  stateDir: string;
  mode: "global" | "repo";
  repoDir: string;
  dryRun: boolean;
  force: boolean;
};

export type CleanResult = {
  removed: string[];
  restored: string[];
  skipped: string[];
  actions: string[];
};

export function runClean(config: CleanConfig): CleanResult {
  const result: CleanResult = { removed: [], restored: [], skipped: [], actions: [] };
  const manifestPath = join(config.stateDir, "managed-files.json");
  const manifest = readManifest(manifestPath);
  const remaining = manifest.files.slice();

  if (config.mode === "global") {
    cleanGlobal(config, remaining, result);
  } else {
    cleanRepo(config, remaining, result);
  }

  writeManifest(manifestPath, { files: remaining });
  return result;
}

function isSymlink(filePath: string): boolean {
  try {
    return lstatSync(filePath).isSymbolicLink();
  } catch {
    return false;
  }
}

function hasSentinel(filePath: string, sentinel: string, jsonSentinel: string): boolean {
  if (isSymlink(filePath)) return true;
  try {
    const content = readFileSync(filePath, "utf8");
    if (filePath.endsWith(".json")) {
      try {
        const parsed: unknown = JSON.parse(content);
        if (hasCommentKey(parsed)) return parsed["//"] === jsonSentinel;
        return false;
      } catch {
        return false;
      }
    }
    return content.startsWith(sentinel);
  } catch {
    return false;
  }
}

function fileExists(filePath: string): boolean {
  return existsSync(filePath) || isSymlink(filePath);
}

function removeFile(
  filePath: string,
  sentinel: string,
  jsonSentinel: string,
  config: CleanConfig,
  result: CleanResult,
  remaining: string[],
): void {
  if (!fileExists(filePath)) {
    const idx = remaining.indexOf(filePath);
    if (idx !== -1) remaining.splice(idx, 1);
    return;
  }

  if (!config.force && !hasSentinel(filePath, sentinel, jsonSentinel)) {
    result.skipped.push(filePath);
    return;
  }

  if (config.dryRun) {
    result.actions.push(`DELETE ${filePath}`);
  } else {
    rmSync(filePath, { force: true });
    result.removed.push(filePath);
    const idx = remaining.indexOf(filePath);
    if (idx !== -1) remaining.splice(idx, 1);
  }
}

function latestBackupOf(backupsDir: string, targetPath: string): string | undefined {
  if (!existsSync(backupsDir)) return undefined;
  const timestamps = readdirSync(backupsDir).sort().reverse();
  for (const ts of timestamps) {
    const candidate = join(backupsDir, ts, targetPath);
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

function restoreBackup(
  targetPath: string,
  backupsDir: string,
  result: CleanResult,
  dryRun: boolean,
): void {
  const backup = latestBackupOf(backupsDir, targetPath);
  if (!backup) return;
  if (dryRun) {
    result.actions.push(`RESTORE ${targetPath} from ${backup}`);
  } else {
    mkdirSync(dirname(targetPath), { recursive: true });
    copyFileSync(backup, targetPath);
    result.restored.push(targetPath);
  }
}

function cleanGlobal(config: CleanConfig, remaining: string[], result: CleanResult): void {
  const sentinel = "# agup: composed";
  const jsonSent = "agup: composed";
  const backupsDir = join(config.stateDir, "backups");
  const snapshot = remaining.slice();

  for (const filePath of snapshot) {
    removeFile(filePath, sentinel, jsonSent, config, result, remaining);
    if (!config.dryRun && result.removed.includes(filePath)) {
      restoreBackup(filePath, backupsDir, result, false);
    } else if (config.dryRun && hasSentinel(filePath, sentinel, jsonSent)) {
      restoreBackup(filePath, backupsDir, result, true);
    }
  }
}

function cleanRepo(config: CleanConfig, remaining: string[], result: CleanResult): void {
  const repoDir = config.repoDir;
  const slug = pathToSlug(repoDir);
  const sentinel = `# agup: ${slug}`;
  const jsonSent = `agup: ${slug}`;
  const repoFiles = remaining.filter((f) => f.startsWith(repoDir + "/"));

  for (const filePath of repoFiles) {
    removeFile(filePath, sentinel, jsonSent, config, result, remaining);
  }

  const excludePath = join(repoDir, ".git", "info", "exclude");
  if (config.dryRun) {
    result.actions.push(`STRIP_EXCLUDE ${excludePath} [${slug}]`);
  } else {
    removeExcludeBlock(excludePath, slug);
  }
}
