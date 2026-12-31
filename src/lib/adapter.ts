import { transformGeminiSubagent } from "./subagent-gemini";
import { transformAntigravitySubagent } from "./subagent-antigravity";
import { mergeJsonSettings } from "./json-merge";
import { transformCodexSubagent } from "./subagent-codex";
import { transformClaudeSubagent } from "./subagent-claude";
import { codexSyncWarnings } from "./codex-warnings";
import { mergeCodexConfig } from "./codex-config";
import type { EffortTarget } from "./effort";
import type { CanonicalSubagent } from "./subagent";

export type GlobalSubagentFile = {
  fileName: string;
  content: string;
  effort: { target: EffortTarget; value: string } | null;
  warnings: string[];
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
  // True when agup is the sole author of the settings file: the target is
  // replaced from the canonical source, never merged, so deletions and moves
  // converge (target ≡ source). Users keep unmanaged keys in the tool's own
  // local settings file, which agup never touches. Claude/Gemini own their
  // settings.json; Codex merges instead (see settingsMerge).
  ownsSettings: boolean;
  // Strategy that surgically merges the canonical settings source into the
  // existing target, preserving unmanaged user content. Present iff
  // ownsSettings is false (Codex's format-preserving TOML). previousFootprint
  // is the opaque provenance blob agup persisted for this target last sync;
  // the returned footprint is what to persist now. sync.ts never inspects it.
  settingsMerge?: (
    source: string,
    existing: string,
    previousFootprint: unknown,
    timestamp: string,
  ) => { content: string; footprint: unknown };
  // Global directory this tool loads subagents from. Null is reserved for a
  // future tool with no global subagent surface; all three current adapters
  // populate it.
  globalSubagentsDir: (homeDir: string) => string | null;
  // Shared executable hooks are copied from base/hooks into each tool's
  // native global hook directory. The hook command remains tool-specific.
  globalHooksDir: (homeDir: string) => string | null;
  // Transform one canonical subagent into its global file. Present iff
  // globalSubagentsDir is non-null.
  globalSubagentFile?: (
    slug: string,
    sourceMarkdown: string,
    parsed?: CanonicalSubagent,
  ) => GlobalSubagentFile;
  // Canonical source / global target for a tool's standalone policy file,
  // materialized verbatim: the target directory (e.g. Gemini's
  // ~/.gemini/policies/) combines every file it finds, so agup only needs to
  // drop its own attributed file byte-identical to source. Null for tools with
  // no such surface.
  globalPolicySource: (agentsHome: string) => string | null;
  globalPolicyTarget: (homeDir: string) => string | null;
  // Non-blocking guardrails on the composed instructions. Absent = no
  // tool-specific silent-defeat conditions to surface (Claude, Gemini).
  syncWarnings?: (composed: string, homeDir: string) => string[];
};

export const CLAUDE_ADAPTER: AgentAdapter = {
  name: "claude",
  loadingStrategy: "reference",
  baseInstructionsPath: (agentsHome) => `${agentsHome}/base/instructions.md`,
  extensionInstructionsPath: (agentsHome) =>
    `${agentsHome}/claude/instructions.md`,
  baseRulesDir: (agentsHome) => `${agentsHome}/base/rules`,
  agentRulesDir: (agentsHome) => `${agentsHome}/claude/rules`,
  cacheFile: (cacheDir) => `${cacheDir}/claude/CLAUDE.md`,
  symlinkTarget: (homeDir) => `${homeDir}/.claude/CLAUDE.md`,
  settingsSource: (agentsHome) => `${agentsHome}/claude/settings.json`,
  settingsTarget: (homeDir) => `${homeDir}/.claude/settings.json`,
  ownsSettings: true,
  globalSubagentsDir: (homeDir) => `${homeDir}/.claude/agents`,
  globalHooksDir: (homeDir) => `${homeDir}/.claude/hooks`,
  globalSubagentFile: (slug, sourceMarkdown, parsed) => {
    const { content, warnings } = transformClaudeSubagent(
      sourceMarkdown,
      slug,
      parsed,
    );
    return { fileName: `${slug}.md`, content, effort: null, warnings };
  },
  globalPolicySource: () => null,
  globalPolicyTarget: () => null,
};

export const CODEX_ADAPTER: AgentAdapter = {
  name: "codex",
  loadingStrategy: "inline",
  baseInstructionsPath: (agentsHome) => `${agentsHome}/base/instructions.md`,
  extensionInstructionsPath: (agentsHome) =>
    `${agentsHome}/codex/instructions.md`,
  baseRulesDir: (agentsHome) => `${agentsHome}/base/rules`,
  agentRulesDir: (agentsHome) => `${agentsHome}/codex/rules`,
  cacheFile: (cacheDir) => `${cacheDir}/codex/AGENTS.md`,
  symlinkTarget: (homeDir) => `${homeDir}/.codex/AGENTS.md`,
  settingsSource: (agentsHome) => `${agentsHome}/codex/config.toml`,
  settingsTarget: (homeDir) => `${homeDir}/.codex/config.toml`,
  ownsSettings: false,
  settingsMerge: mergeCodexConfig,
  globalSubagentsDir: (homeDir) => `${homeDir}/.codex/agents`,
  globalHooksDir: (homeDir) => `${homeDir}/.codex/hooks`,
  globalSubagentFile: (slug, sourceMarkdown, parsed) => {
    const { content, effort, warnings } = transformCodexSubagent(
      sourceMarkdown,
      slug,
      parsed,
    );
    return { fileName: `${slug}.toml`, content, effort, warnings };
  },
  syncWarnings: (composed, homeDir) => codexSyncWarnings(composed, homeDir),
  globalPolicySource: () => null,
  globalPolicyTarget: () => null,
};

export const GEMINI_ADAPTER: AgentAdapter = {
  name: "gemini",
  loadingStrategy: "inline",
  baseInstructionsPath: (agentsHome) => `${agentsHome}/base/instructions.md`,
  extensionInstructionsPath: (agentsHome) =>
    `${agentsHome}/gemini/instructions.md`,
  baseRulesDir: (agentsHome) => `${agentsHome}/base/rules`,
  agentRulesDir: (agentsHome) => `${agentsHome}/gemini/rules`,
  cacheFile: (cacheDir) => `${cacheDir}/gemini/GEMINI.md`,
  symlinkTarget: (homeDir) => `${homeDir}/.gemini/GEMINI.md`,
  settingsSource: (agentsHome) => `${agentsHome}/gemini/settings.json`,
  settingsTarget: (homeDir) => `${homeDir}/.gemini/settings.json`,
  ownsSettings: true,
  globalSubagentsDir: (homeDir) => `${homeDir}/.gemini/agents`,
  globalHooksDir: (homeDir) => `${homeDir}/.gemini/hooks`,
  globalSubagentFile: (slug, sourceMarkdown, parsed) => {
    const { content, warnings } = transformGeminiSubagent(
      sourceMarkdown,
      slug,
      parsed,
    );
    return { fileName: `${slug}.md`, content, effort: null, warnings };
  },
  globalPolicySource: (agentsHome) => `${agentsHome}/gemini/policies/agup.toml`,
  globalPolicyTarget: (homeDir) => `${homeDir}/.gemini/policies/agup.toml`,
};

export const ANTIGRAVITY_ADAPTER: AgentAdapter = {
  name: "antigravity",
  loadingStrategy: "inline",
  baseInstructionsPath: (agentsHome) => `${agentsHome}/base/instructions.md`,
  extensionInstructionsPath: (agentsHome) =>
    `${agentsHome}/antigravity/instructions.md`,
  baseRulesDir: (agentsHome) => `${agentsHome}/base/rules`,
  agentRulesDir: (agentsHome) => `${agentsHome}/antigravity/rules`,
  cacheFile: (cacheDir) => `${cacheDir}/antigravity/AGENTS.md`,
  symlinkTarget: (homeDir) => `${homeDir}/.gemini/AGENTS.md`,
  settingsSource: (agentsHome) => `${agentsHome}/antigravity/settings.json`,
  settingsTarget: (homeDir) =>
    `${homeDir}/.gemini/antigravity-cli/settings.json`,
  ownsSettings: false,
  settingsMerge: mergeJsonSettings,
  globalSubagentsDir: (homeDir) => `${homeDir}/.gemini/config/agents`,
  globalHooksDir: (homeDir) => `${homeDir}/.gemini/antigravity-cli/hooks`,
  globalSubagentFile: (slug, sourceMarkdown, parsed) => {
    const { content, warnings } = transformAntigravitySubagent(
      sourceMarkdown,
      slug,
      parsed,
    );
    return { fileName: `${slug}/agent.md`, content, effort: null, warnings };
  },
  globalPolicySource: (agentsHome) =>
    `${agentsHome}/antigravity/policies/agup.toml`,
  globalPolicyTarget: (homeDir) =>
    `${homeDir}/.gemini/policies/agup-antigravity.toml`,
};

export const ADAPTERS: AgentAdapter[] = [
  CLAUDE_ADAPTER,
  CODEX_ADAPTER,
  GEMINI_ADAPTER,
  ANTIGRAVITY_ADAPTER,
];
