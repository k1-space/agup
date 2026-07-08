import { transformGeminiSubagent } from "./subagent-gemini";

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
  // Workspace dir where canonical base/subagents/*.md materialize for this tool.
  // Null until a tool's own subagent-transform story lands (Codex, Gemini).
  subagentsTargetDir: (projectRoot: string) => string | null;
  // Reshape canonical subagent markdown for this tool's frontmatter schema
  // before it is written. Absent = write verbatim (Claude's contract).
  transformSubagent?: (sourceMarkdown: string) => string;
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
  subagentsTargetDir: (projectRoot) => `${projectRoot}/.claude/agents`,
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
  settingsSource: (_agentsHome) => null,
  settingsTarget: (_homeDir) => null,
  subagentsTargetDir: (_projectRoot) => null,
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
  settingsSource: (_agentsHome) => null,
  settingsTarget: (_homeDir) => null,
  subagentsTargetDir: (projectRoot) => `${projectRoot}/.gemini/agents`,
  transformSubagent: transformGeminiSubagent,
};

export const ADAPTERS: AgentAdapter[] = [CLAUDE_ADAPTER, CODEX_ADAPTER, GEMINI_ADAPTER];
