import { readdirSync, readFileSync, existsSync, mkdirSync, writeFileSync } from "fs";
import { join, basename } from "path";
import { parseRuleMeta } from "./rule";
import { ensureGitExclude } from "./git-exclude";
import { isErrnoException } from "./fs";

export type SyncLocalConfig = {
  agentsHome: string;
  projectRoot: string;
  dryRun: boolean;
  force: boolean;
};

export type SyncLocalResult = {
  changed: string[];
  skipped: string[];
  collisions: string[];
  actions: string[];
};

export class SyncLocalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SyncLocalError";
  }
}

const SENTINEL = "<!-- agup:composed -->";

function collectRulePaths(rulesDir: string): string[] {
  try {
    return readdirSync(rulesDir)
      .filter((f) => f.endsWith(".md"))
      .map((f) => join(rulesDir, f));
  } catch (err) {
    if (isErrnoException(err) && err.code === "ENOENT") return [];
    throw err;
  }
}

export function syncLocal(config: SyncLocalConfig): SyncLocalResult {
  const { agentsHome, projectRoot, dryRun, force } = config;

  if (!existsSync(agentsHome)) {
    throw new SyncLocalError(`agents home not found: ${agentsHome}`);
  }

  if (!existsSync(join(projectRoot, ".git"))) {
    throw new SyncLocalError(`not a git repository: ${projectRoot} (no .git directory found)`);
  }

  const targetDir = join(projectRoot, ".claude", "rules");
  const result: SyncLocalResult = { changed: [], skipped: [], collisions: [], actions: [] };

  const baseRulePaths = collectRulePaths(join(agentsHome, "base", "rules"));
  const claudeRulePaths = collectRulePaths(join(agentsHome, "claude", "rules"));

  // Deduplicate by stem — claude wins over base; warn on collision
  const stemMap = new Map<string, string>();
  for (const p of baseRulePaths) stemMap.set(basename(p, ".md"), p);
  for (const p of claudeRulePaths) {
    const stem = basename(p, ".md");
    if (stemMap.has(stem)) {
      result.collisions.push(stem);
      result.actions.push(`COLLISION: ${stem} exists in both base and claude rules; claude wins`);
    }
    stemMap.set(stem, p);
  }
  const rulePaths = [...stemMap.values()];

  for (const sourcePath of rulePaths) {
    const raw = readFileSync(sourcePath, "utf8");
    const stem = basename(sourcePath, ".md");
    const { meta } = parseRuleMeta(raw, stem);

    if (meta.providers.length > 0 && !meta.providers.includes("claude")) continue;

    const targetPath = join(targetDir, `agup-${stem}.md`);
    const composed = `${SENTINEL}\n<!-- agup:provenance ${sourcePath} -->\n${raw}`;

    if (existsSync(targetPath)) {
      const existing = readFileSync(targetPath, "utf8");
      if (!existing.includes(SENTINEL) && !force) {
        result.skipped.push(targetPath);
        result.actions.push(`SKIP ${targetPath} (no sentinel, use --force)`);
        continue;
      }
    }

    if (dryRun) {
      result.actions.push(`WRITE ${targetPath}`);
    } else {
      mkdirSync(targetDir, { recursive: true });
      writeFileSync(targetPath, composed, "utf8");
      result.changed.push(targetPath);
    }
  }

  if (!dryRun) {
    ensureGitExclude(projectRoot, "agup-*");
  } else {
    result.actions.push(`EXCLUDE agup-* in ${join(projectRoot, ".git", "info", "exclude")}`);
  }

  return result;
}
