import { existsSync, mkdirSync, readFileSync } from "fs";
import { join } from "path";
import { ParseError, deepMergeJson, parseJsonObject, writeFileIfChanged } from "./fs";
import { addToManifest } from "./manifest";
import { pathToSlug } from "./slug";
import { appendExcludeBlock } from "./exclude";

const CANONICAL_BASE = "~/.config/agents";

export type OverlayConfig = {
  agentsHome: string;
  repoDir: string;
  stateDir: string;
  dryRun: boolean;
  tools: Array<"claude" | "codex" | "gemini">;
};

export type OverlayResult = {
  changed: string[];
  skipped: string[];
  actions: string[];
};

export function runOverlay(config: OverlayConfig): OverlayResult {
  const result: OverlayResult = { changed: [], skipped: [], actions: [] };
  if (config.tools.includes("claude")) overlayClaude(config, result);
  return result;
}

function overlayClaude(config: OverlayConfig, result: OverlayResult): void {
  const { agentsHome, repoDir, stateDir, dryRun } = config;
  const slug = pathToSlug(repoDir);
  const manifestPath = join(stateDir, "managed-files.json");
  const excludePath = join(repoDir, ".git", "info", "exclude");

  const projOverrideDir = join(agentsHome, "projects", slug, "overrides");
  const hasProjectOverride = existsSync(join(projOverrideDir, "claude.md"));

  const claudeLocalMdPath = join(repoDir, "CLAUDE.local.md");
  const claudeLocalLines = [`# agup: ${slug}`, "", `@${CANONICAL_BASE}/overrides/claude.md`];
  if (hasProjectOverride) {
    claudeLocalLines.push(`@${CANONICAL_BASE}/projects/${slug}/overrides/claude.md`);
  }
  claudeLocalLines.push("");
  const claudeLocalContent = claudeLocalLines.join("\n");

  const settingsLocalPath = join(repoDir, ".claude", "settings.local.json");
  const canonicalSettings = join(agentsHome, "settings", "claude.json");
  const canonicalJson = existsSync(canonicalSettings)
    ? parseJsonObject(readFileSync(canonicalSettings, "utf8"))
    : {};
  const projSettingsPath = join(agentsHome, "projects", slug, "settings", "claude.json");
  const projJson = existsSync(projSettingsPath)
    ? parseJsonObject(readFileSync(projSettingsPath, "utf8"))
    : {};
  const mergedSettings = deepMergeJson(
    { "//": `agup: ${slug}` },
    deepMergeJson(canonicalJson, projJson),
  );
  const settingsContent = JSON.stringify(mergedSettings, null, 2) + "\n";

  const excludeEntries = ["CLAUDE.local.md", ".claude/settings.local.json"];

  if (!dryRun) {
    mkdirSync(stateDir, { recursive: true });
    mkdirSync(join(repoDir, ".claude"), { recursive: true });

    if (
      existsSync(claudeLocalMdPath) &&
      !readFileSync(claudeLocalMdPath, "utf8").startsWith(`# agup: ${slug}`)
    ) {
      result.skipped.push(claudeLocalMdPath);
    } else {
      const c1 = writeFileIfChanged(claudeLocalMdPath, claudeLocalContent);
      if (c1) result.changed.push(claudeLocalMdPath);
      addToManifest(manifestPath, claudeLocalMdPath);
    }

    if (existsSync(settingsLocalPath)) {
      try {
        const existing = parseJsonObject(readFileSync(settingsLocalPath, "utf8"));
        if (existing["//"] !== `agup: ${slug}`) {
          result.skipped.push(settingsLocalPath);
        } else {
          const c2 = writeFileIfChanged(settingsLocalPath, settingsContent);
          if (c2) result.changed.push(settingsLocalPath);
          addToManifest(manifestPath, settingsLocalPath);
        }
      } catch (err) {
        if (!(err instanceof ParseError)) throw err;
        result.skipped.push(settingsLocalPath);
      }
    } else {
      const c2 = writeFileIfChanged(settingsLocalPath, settingsContent);
      if (c2) result.changed.push(settingsLocalPath);
      addToManifest(manifestPath, settingsLocalPath);
    }

    appendExcludeBlock(excludePath, slug, excludeEntries);
  } else {
    result.actions.push(`WRITE ${claudeLocalMdPath}`);
    result.actions.push(`WRITE ${settingsLocalPath}`);
    result.actions.push(`EXCLUDE ${excludeEntries.join(", ")} in ${excludePath}`);
  }
}
