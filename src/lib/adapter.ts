export type AgentAdapter = {
  name: string;
  baseInstructionsPath: (agentsHome: string) => string;
  extensionInstructionsPath: (agentsHome: string) => string | null;
  baseRulesDir: (agentsHome: string) => string;
  agentRulesDir: (agentsHome: string) => string | null;
  cacheFile: (cacheDir: string) => string;
  symlinkTarget: (homeDir: string) => string;
  settingsSource: (agentsHome: string) => string | null;
  settingsTarget: (homeDir: string) => string | null;
};

export const CLAUDE_ADAPTER: AgentAdapter = {
  name: "claude",
  baseInstructionsPath: (agentsHome) => `${agentsHome}/CLAUDE.md`,
  extensionInstructionsPath: (agentsHome) => `${agentsHome}/CLAUDE.local.md`,
  baseRulesDir: (agentsHome) => `${agentsHome}/rules`,
  agentRulesDir: (agentsHome) => `${agentsHome}/claude-rules`,
  cacheFile: (cacheDir) => `${cacheDir}/claude/CLAUDE.md`,
  symlinkTarget: (homeDir) => `${homeDir}/.claude/CLAUDE.md`,
  settingsSource: (_agentsHome) => null,
  settingsTarget: (_homeDir) => null,
};

export const ADAPTERS: AgentAdapter[] = [CLAUDE_ADAPTER];
