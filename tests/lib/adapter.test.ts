import { describe, it, expect } from "bun:test";
import { CLAUDE_ADAPTER, GEMINI_ADAPTER } from "../../src/lib/adapter";

describe("CLAUDE_ADAPTER", () => {
  it("has non-empty name", () => {
    expect(CLAUDE_ADAPTER.name.length).toBeGreaterThan(0);
  });

  it("baseInstructionsPath returns path containing agentsHome", () => {
    expect(CLAUDE_ADAPTER.baseInstructionsPath("/agents")).toContain("/agents");
  });

  it("extensionInstructionsPath returns path containing agentsHome", () => {
    const result = CLAUDE_ADAPTER.extensionInstructionsPath("/agents");
    expect(result).toContain("/agents");
  });

  it("baseRulesDir returns path containing agentsHome", () => {
    expect(CLAUDE_ADAPTER.baseRulesDir("/agents")).toContain("/agents");
  });

  it("agentRulesDir returns path containing agentsHome", () => {
    const result = CLAUDE_ADAPTER.agentRulesDir("/agents");
    expect(result).toContain("/agents");
  });

  it("cacheFile contains the cacheDir argument", () => {
    expect(CLAUDE_ADAPTER.cacheFile("/my/cache")).toContain("/my/cache");
  });

  it("symlinkTarget contains the homeDir argument", () => {
    expect(CLAUDE_ADAPTER.symlinkTarget("/home/bob")).toContain("/home/bob");
  });

  it("settingsSource returns path containing agentsHome", () => {
    const result = CLAUDE_ADAPTER.settingsSource("/agents");
    expect(result).toContain("/agents");
  });

  it("settingsTarget returns path containing homeDir", () => {
    const result = CLAUDE_ADAPTER.settingsTarget("/home/user");
    expect(result).toContain("/home/user");
  });

  it("subagentsTargetDir returns the workspace .claude/agents dir under projectRoot", () => {
    expect(CLAUDE_ADAPTER.subagentsTargetDir("/proj")).toBe("/proj/.claude/agents");
  });

  it("globalSubagentsDir is null — Claude subagents are workspace-local", () => {
    expect(CLAUDE_ADAPTER.globalSubagentsDir("/home/user")).toBeNull();
  });
});

describe("GEMINI_ADAPTER", () => {
  it("settingsSource returns the canonical gemini/settings.json under agentsHome", () => {
    expect(GEMINI_ADAPTER.settingsSource("/agents")).toBe("/agents/gemini/settings.json");
  });

  it("settingsTarget returns the global ~/.gemini/settings.json under homeDir", () => {
    expect(GEMINI_ADAPTER.settingsTarget("/home/user")).toBe("/home/user/.gemini/settings.json");
  });
});
