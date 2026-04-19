import { existsSync, readFileSync, rmSync, lstatSync } from "fs";
import { join } from "path";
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
  repoDir: string | undefined;
  dryRun: boolean;
  force: boolean;
};

export type CleanResult = {
  removed: string[];
  skipped: string[];
  actions: string[];
};

export function runClean(config: CleanConfig): CleanResult {
  const result: CleanResult = { removed: [], skipped: [], actions: [] };
  const manifestPath = join(config.stateDir, "managed-files.json");
  const manifest = readManifest(manifestPath);

  if (config.mode === "global") {
    cleanGlobal(config, manifest.files, result, manifestPath);
  } else {
    const repoDir = config.repoDir ?? process.cwd();
    cleanRepo(config, repoDir, manifest.files, result, manifestPath);
  }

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

function removeFromManifest(manifestPath: string, files: string[], filePath: string): void {
  const idx = files.indexOf(filePath);
  if (idx !== -1) {
    files.splice(idx, 1);
    writeManifest(manifestPath, { files });
  }
}

function removeFile(
  filePath: string,
  sentinel: string,
  jsonSentinel: string,
  config: CleanConfig,
  result: CleanResult,
  manifestFiles: string[],
  manifestPath: string,
): void {
  if (!fileExists(filePath)) {
    removeFromManifest(manifestPath, manifestFiles, filePath);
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
    removeFromManifest(manifestPath, manifestFiles, filePath);
  }
}

function cleanGlobal(
  config: CleanConfig,
  manifestFiles: string[],
  result: CleanResult,
  manifestPath: string,
): void {
  const sentinel = "# agup: global";
  const jsonSent = "agup: global";
  const snapshot = manifestFiles.slice();
  for (const filePath of snapshot) {
    removeFile(filePath, sentinel, jsonSent, config, result, manifestFiles, manifestPath);
  }
}

function cleanRepo(
  config: CleanConfig,
  repoDir: string,
  manifestFiles: string[],
  result: CleanResult,
  manifestPath: string,
): void {
  const slug = pathToSlug(repoDir);
  const sentinel = `# agup: ${slug}`;
  const jsonSent = `agup: ${slug}`;
  const repoFiles = manifestFiles.filter((f) => f.startsWith(repoDir + "/"));

  for (const filePath of repoFiles) {
    removeFile(filePath, sentinel, jsonSent, config, result, manifestFiles, manifestPath);
  }

  const excludePath = join(repoDir, ".git", "info", "exclude");
  if (config.dryRun) {
    result.actions.push(`STRIP_EXCLUDE ${excludePath} [${slug}]`);
  } else {
    removeExcludeBlock(excludePath, slug);
  }
}
