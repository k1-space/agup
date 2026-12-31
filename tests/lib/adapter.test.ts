import { describe, it, expect } from "bun:test";
import {
  CLAUDE_ADAPTER,
  GEMINI_ADAPTER,
  ANTIGRAVITY_ADAPTER,
} from "../../src/lib/adapter";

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

  it("globalSubagentsDir returns the global ~/.claude/agents dir", () => {
    expect(CLAUDE_ADAPTER.globalSubagentsDir("/home/user")).toBe(
      "/home/user/.claude/agents",
    );
  });

  it("globalSubagentFile round-trips content verbatim, naming the target <slug>.md", () => {
    const source = "---\nname: reviewer\n---\n# body\n";
    const file = CLAUDE_ADAPTER.globalSubagentFile?.("reviewer", source);
    expect(file?.fileName).toBe("reviewer.md");
    expect(file?.content).toBe(source);
    expect(file?.effort).toBeNull();
  });

  it("globalPolicySource returns null (no global policy surface)", () => {
    expect(CLAUDE_ADAPTER.globalPolicySource("/agents")).toBeNull();
  });

  it("globalPolicyTarget returns null (no global policy surface)", () => {
    expect(CLAUDE_ADAPTER.globalPolicyTarget("/home/user")).toBeNull();
  });
});

describe("GEMINI_ADAPTER", () => {
  it("settingsSource returns the canonical gemini/settings.json under agentsHome", () => {
    expect(GEMINI_ADAPTER.settingsSource("/agents")).toBe(
      "/agents/gemini/settings.json",
    );
  });

  it("settingsTarget returns the global ~/.gemini/settings.json under homeDir", () => {
    expect(GEMINI_ADAPTER.settingsTarget("/home/user")).toBe(
      "/home/user/.gemini/settings.json",
    );
  });

  it("globalPolicySource returns the canonical gemini/policies/agup.toml under agentsHome", () => {
    expect(GEMINI_ADAPTER.globalPolicySource("/agents")).toBe(
      "/agents/gemini/policies/agup.toml",
    );
  });

  it("globalPolicyTarget returns the global ~/.gemini/policies/agup.toml under homeDir", () => {
    expect(GEMINI_ADAPTER.globalPolicyTarget("/home/user")).toBe(
      "/home/user/.gemini/policies/agup.toml",
    );
  });
});

describe("ANTIGRAVITY_ADAPTER", () => {
  it("settingsSource returns canonical antigravity/settings.json under agentsHome", () => {
    expect(ANTIGRAVITY_ADAPTER.settingsSource("/agents")).toBe(
      "/agents/antigravity/settings.json",
    );
  });

  it("settingsTarget returns ~/.gemini/antigravity-cli/settings.json under homeDir", () => {
    expect(ANTIGRAVITY_ADAPTER.settingsTarget("/home/user")).toBe(
      "/home/user/.gemini/antigravity-cli/settings.json",
    );
  });

  it("globalPolicySource returns canonical antigravity/policies/agup.toml under agentsHome", () => {
    expect(ANTIGRAVITY_ADAPTER.globalPolicySource("/agents")).toBe(
      "/agents/antigravity/policies/agup.toml",
    );
  });

  it("globalPolicyTarget returns a dedicated Antigravity policy path", () => {
    expect(ANTIGRAVITY_ADAPTER.globalPolicyTarget("/home/user")).toBe(
      "/home/user/.gemini/policies/agup-antigravity.toml",
    );
  });

  it("globalSubagentsDir returns ~/.gemini/config/agents under homeDir", () => {
    expect(ANTIGRAVITY_ADAPTER.globalSubagentsDir("/home/user")).toBe(
      "/home/user/.gemini/config/agents",
    );
  });

  it("globalSubagentFile names the target <slug>/agent.md", () => {
    const source =
      "---\nname: reviewer\ndescription: Reviews the diff\nmainAgent: true\n---\n# body\n";
    const file = ANTIGRAVITY_ADAPTER.globalSubagentFile?.("reviewer", source);
    expect(file?.fileName).toBe("reviewer/agent.md");
    expect(file?.effort).toBeNull();
  });
});
