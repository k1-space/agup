import { transformGeminiSubagent } from "./subagent-gemini";
import { transformCodexSubagent } from "./subagent-codex";
import { codexSyncWarnings } from "./codex-warnings";
import { mergeJsonSettings } from "./fs";
import { mergeCodexConfig } from "./codex-config";
import type { EffortTarget } from "./effort";

export type GlobalSubagentFile = {
  fileName: string;
  content: string;
  effort: { target: EffortTarget; value: string } | null;
};

export type AgentAdapter = {
  name: string;
  loadingStrategy: "reference" | "inline";
  baseInstructionsPath: (agentsHome: string) => string;
  extensionInstructionsPath: (agentsHome: string) => string | null;
  baseRulesDir: (agentsHome: string) => string;
  agentRulesDir: (agentsHome: string) => string | null;
  cacheFile: (cacheDir: string) => string;
  symlinkTarget: (homeDir: string) => string;
  settingsSource: (agentsHome: string) => string | null;
  settingsTarget: (homeDir: string) => string | null;
  // Strategy that merges the canonical settings source into the existing
  // target content. Claude/Gemini deep-merge JSON; Codex surgically edits its
  // format-preserving TOML. Lets the sync engine pick the merge without
  // branching on the adapter name.
  settingsMerge: (source: string, existing: string) => string;
  // Workspace dir where canonical base/subagents/*.md materialize for this tool.
  // Null until a tool's own subagent-transform story lands (Codex, Gemini).
  subagentsTargetDir: (projectRoot: string) => string | null;
  // Reshape canonical subagent markdown for this tool's frontmatter schema
  // before it is written. Absent = write verbatim (Claude's contract).
  transformSubagent?: (sourceMarkdown: string) => string;
  // Global directory this tool loads subagents from, or null when its
  // subagents are workspace-local (Claude, Gemini). Codex loads ONLY from the
  // global ~/.codex/agents/*.toml; the project-local dir is inert.
  globalSubagentsDir: (homeDir: string) => string | null;
  // Transform one canonical subagent into its global file. Present iff
  // globalSubagentsDir is non-null.
  globalSubagentFile?: (slug: string, sourceMarkdown: string) => GlobalSubagentFile;
  // Non-blocking guardrails on the composed instructions. Absent = no
  // tool-specific silent-defeat conditions to surface (Claude, Gemini).
  syncWarnings?: (composed: string, homeDir: string) => string[];
};

export const CLAUDE_ADAPTER: AgentAdapter = {
  name: "claude",
  loadingStrategy: "reference",
  baseInstructionsPath: (agentsHome) => `${agentsHome}/base/instructions.md`,
  extensionInstructionsPath: (agentsHome) => `${agentsHome}/claude/instructions.md`,
  baseRulesDir: (agentsHome) => `${agentsHome}/base/rules`,
  agentRulesDir: (agentsHome) => `${agentsHome}/claude/rules`,
  cacheFile: (cacheDir) => `${cacheDir}/claude/CLAUDE.md`,
  symlinkTarget: (homeDir) => `${homeDir}/.claude/CLAUDE.md`,
  settingsSource: (agentsHome) => `${agentsHome}/claude/settings.json`,
  settingsTarget: (homeDir) => `${homeDir}/.claude/settings.json`,
  settingsMerge: mergeJsonSettings,
  subagentsTargetDir: (projectRoot) => `${projectRoot}/.claude/agents`,
  globalSubagentsDir: (homeDir) => `${homeDir}/.claude/agents`,
  globalSubagentFile: (slug, sourceMarkdown) => ({
    fileName: `${slug}.md`,
    content: sourceMarkdown,
    effort: null,
  }),
};

export const CODEX_ADAPTER: AgentAdapter = {
  name: "codex",
  loadingStrategy: "inline",
  baseInstructionsPath: (agentsHome) => `${agentsHome}/base/instructions.md`,
  extensionInstructionsPath: (agentsHome) => `${agentsHome}/codex/instructions.md`,
  baseRulesDir: (agentsHome) => `${agentsHome}/base/rules`,
  agentRulesDir: (agentsHome) => `${agentsHome}/codex/rules`,
  cacheFile: (cacheDir) => `${cacheDir}/codex/AGENTS.md`,
  symlinkTarget: (homeDir) => `${homeDir}/.codex/AGENTS.md`,
  settingsSource: (agentsHome) => `${agentsHome}/codex/config.toml`,
  settingsTarget: (homeDir) => `${homeDir}/.codex/config.toml`,
  settingsMerge: mergeCodexConfig,
  subagentsTargetDir: (_projectRoot) => null,
  globalSubagentsDir: (homeDir) => `${homeDir}/.codex/agents`,
  globalSubagentFile: (slug, sourceMarkdown) => {
    const { content, effort } = transformCodexSubagent(sourceMarkdown, slug);
    return { fileName: `${slug}.toml`, content, effort };
  },
  syncWarnings: (composed, homeDir) => codexSyncWarnings(composed, homeDir),
};

export const GEMINI_ADAPTER: AgentAdapter = {
  name: "gemini",
  loadingStrategy: "inline",
  baseInstructionsPath: (agentsHome) => `${agentsHome}/base/instructions.md`,
  extensionInstructionsPath: (agentsHome) => `${agentsHome}/gemini/instructions.md`,
  baseRulesDir: (agentsHome) => `${agentsHome}/base/rules`,
  agentRulesDir: (agentsHome) => `${agentsHome}/gemini/rules`,
  cacheFile: (cacheDir) => `${cacheDir}/gemini/GEMINI.md`,
  symlinkTarget: (homeDir) => `${homeDir}/.gemini/GEMINI.md`,
  settingsSource: (agentsHome) => `${agentsHome}/gemini/settings.json`,
  settingsTarget: (homeDir) => `${homeDir}/.gemini/settings.json`,
  settingsMerge: mergeJsonSettings,
  subagentsTargetDir: (projectRoot) => `${projectRoot}/.gemini/agents`,
  transformSubagent: transformGeminiSubagent,
  globalSubagentsDir: (homeDir) => `${homeDir}/.gemini/agents`,
  globalSubagentFile: (slug, sourceMarkdown) => ({
    fileName: `${slug}.md`,
    content: transformGeminiSubagent(sourceMarkdown),
    effort: null,
  }),
};

export const ADAPTERS: AgentAdapter[] = [CLAUDE_ADAPTER, CODEX_ADAPTER, GEMINI_ADAPTER];
