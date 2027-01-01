import { transformAntigravitySubagent } from "./subagent-antigravity";
import { transformCodexSubagent } from "./subagent-codex";
import { transformClaudeSubagent } from "./subagent-claude";
import { codexSyncWarnings } from "./codex-warnings";
import { mergeCodexConfig } from "./codex-config";
import {
  planWithDrift,
  planWithMerge,
  type SettingsPlanner,
} from "./settings-planner";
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
  // Decides what the agent's settings file should hold (see
  // settings-planner.ts).
  planSettings: SettingsPlanner;
  // Whether a settings file agup never wrote is left alone unless --force.
  settingsNeedForceToAdopt: boolean;
  // Global directory this agent loads subagents from. Null is reserved for a
  // future agent with no global subagent surface; all three current adapters
  // populate it.
  globalSubagentsDir: (homeDir: string) => string | null;
  // Shared executable hooks are copied from base/hooks into each agent's
  // native global hook directory. The hook command remains agent-specific.
  globalHooksDir: (homeDir: string) => string | null;
  // Transform one canonical subagent into its global file. Present iff
  // globalSubagentsDir is non-null.
  globalSubagentFile?: (
    slug: string,
    sourceMarkdown: string,
    parsed?: CanonicalSubagent,
  ) => GlobalSubagentFile;
  // Canonical source / global target for an agent's standalone policy file,
  // materialized verbatim under a file name of agup's own, so other policy
  // files in the same directory stay untouched. Null for agents with no such
  // surface.
  globalPolicySource: (agentsHome: string) => string | null;
  globalPolicyTarget: (homeDir: string) => string | null;
  // Non-blocking guardrails on the composed instructions. Absent = no
  // agent-specific silent-defeat conditions to surface.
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
  planSettings: planWithDrift({ mustMatchSource: ["permissions", "sandbox"] }),
  settingsNeedForceToAdopt: true,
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
  planSettings: planWithMerge(mergeCodexConfig),
  settingsNeedForceToAdopt: false,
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
  planSettings: planWithDrift({
    mustMatchSource: [
      "permissions",
      "enableTerminalSandbox",
      "toolPermission",
      "agentMode",
      "allowNonWorkspaceAccess",
      "sandboxProxy",
    ],
  }),
  settingsNeedForceToAdopt: false,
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
  ANTIGRAVITY_ADAPTER,
];
