import { readdirSync, readFileSync, existsSync, mkdirSync, copyFileSync } from "fs";
import { join } from "path";
import { deepMergeJson, parseJsonObject, writeFileIfChanged, ensureSymlink } from "./fs";
import { addToManifest } from "./manifest";

const SENTINEL = "# agup: global";
const CANONICAL_BASE = "~/.config/agents";

export type SyncConfig = {
  agentsHome: string;
  claudeDir: string;
  stateDir: string;
  dryRun: boolean;
  force: boolean;
  tools: Array<"claude" | "codex" | "gemini">;
};

export type SyncResult = {
  changed: string[];
  skipped: string[];
  actions: string[];
};

export function runSync(config: SyncConfig): SyncResult {
  const result: SyncResult = { changed: [], skipped: [], actions: [] };
  if (config.tools.includes("claude")) syncClaude(config, result);
  return result;
}

function backupIfExists(src: string, backupDir: string): void {
  if (!existsSync(src)) return;
  const dest = join(backupDir, src);
  mkdirSync(join(backupDir, src.replace(/\/[^/]+$/, "")), { recursive: true });
  copyFileSync(src, dest);
}

function syncClaude(config: SyncConfig, result: SyncResult): void {
  const { agentsHome, claudeDir, stateDir, dryRun, force } = config;
  const manifestPath = join(stateDir, "managed-files.json");
  const backupDir = join(stateDir, "backups", String(Date.now()));

  if (!dryRun) {
    mkdirSync(claudeDir, { recursive: true });
    mkdirSync(stateDir, { recursive: true });
  }

  const claudeMdPath = join(claudeDir, "CLAUDE.md");
  const claudeMdContent = [
    SENTINEL,
    "",
    `@${CANONICAL_BASE}/AGENTS.md`,
    `@${CANONICAL_BASE}/overrides/claude.md`,
    "",
  ].join("\n");

  if (!dryRun) {
    if (existsSync(claudeMdPath)) {
      const existing = readFileSync(claudeMdPath, "utf8");
      if (!existing.startsWith(SENTINEL) && !force) {
        result.skipped.push(claudeMdPath);
        result.actions.push(`SKIP ${claudeMdPath} (no sentinel; use --force)`);
      } else {
        backupIfExists(claudeMdPath, backupDir);
        const changed = writeFileIfChanged(claudeMdPath, claudeMdContent);
        if (changed) result.changed.push(claudeMdPath);
        addToManifest(manifestPath, claudeMdPath);
      }
    } else {
      writeFileIfChanged(claudeMdPath, claudeMdContent);
      result.changed.push(claudeMdPath);
      addToManifest(manifestPath, claudeMdPath);
    }
  } else {
    result.actions.push(`WRITE ${claudeMdPath}`);
  }

  const rulesDir = join(agentsHome, "rules");
  const claudeRulesDir = join(claudeDir, "rules");
  if (existsSync(rulesDir)) {
    for (const file of readdirSync(rulesDir).filter((f) => f.endsWith(".md"))) {
      const target = join(rulesDir, file);
      const linkPath = join(claudeRulesDir, file);
      if (!dryRun) {
        const changed = ensureSymlink(target, linkPath);
        if (changed) result.changed.push(linkPath);
        addToManifest(manifestPath, linkPath);
      } else {
        result.actions.push(`SYMLINK ${linkPath} -> ${target}`);
      }
    }
  }

  const hooksDir = join(agentsHome, "hooks");
  const claudeHooksDir = join(claudeDir, "hooks");
  if (existsSync(hooksDir)) {
    for (const file of readdirSync(hooksDir)) {
      const target = join(hooksDir, file);
      const linkPath = join(claudeHooksDir, file);
      if (!dryRun) {
        const changed = ensureSymlink(target, linkPath);
        if (changed) result.changed.push(linkPath);
        addToManifest(manifestPath, linkPath);
      } else {
        result.actions.push(`SYMLINK ${linkPath} -> ${target}`);
      }
    }
  }

  const canonicalSettings = join(agentsHome, "settings", "claude.json");
  const targetSettings = join(claudeDir, "settings.json");
  if (existsSync(canonicalSettings)) {
    const canonical = parseJsonObject(readFileSync(canonicalSettings, "utf8"));
    const existing = existsSync(targetSettings)
      ? parseJsonObject(readFileSync(targetSettings, "utf8"))
      : {};
    const merged = deepMergeJson(existing, canonical);
    const content = JSON.stringify(merged, null, 2) + "\n";
    if (!dryRun) {
      backupIfExists(targetSettings, backupDir);
      const changed = writeFileIfChanged(targetSettings, content);
      if (changed) result.changed.push(targetSettings);
      addToManifest(manifestPath, targetSettings);
    } else {
      result.actions.push(`MERGE ${targetSettings}`);
    }
  }
}
