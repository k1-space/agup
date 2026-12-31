import { describe, it, expect } from "bun:test";
import {
  CLAUDE_ADAPTER,
  CODEX_ADAPTER,
  GEMINI_ADAPTER,
  ANTIGRAVITY_ADAPTER,
  ADAPTERS,
} from "../../src/lib/adapter";

describe("ADAPTERS", () => {
  it("contains CLAUDE_ADAPTER", () => {
    expect(ADAPTERS).toContain(CLAUDE_ADAPTER);
  });

  it("contains CODEX_ADAPTER", () => {
    expect(ADAPTERS).toContain(CODEX_ADAPTER);
  });

  it("contains GEMINI_ADAPTER", () => {
    expect(ADAPTERS).toContain(GEMINI_ADAPTER);
  });

  it("contains ANTIGRAVITY_ADAPTER", () => {
    expect(ADAPTERS).toContain(ANTIGRAVITY_ADAPTER);
  });
});

describe("CODEX_ADAPTER", () => {
  it("is exported from adapter.ts", () => {
    expect(CODEX_ADAPTER).toBeDefined();
  });

  it("has name codex", () => {
    expect(CODEX_ADAPTER.name).toBe("codex");
  });

  it("has inline loading strategy", () => {
    expect(CODEX_ADAPTER.loadingStrategy).toBe("inline");
  });

  it("cacheFile returns path ending in codex/AGENTS.md", () => {
    expect(CODEX_ADAPTER.cacheFile("/cache")).toBe("/cache/codex/AGENTS.md");
  });

  it("symlinkTarget returns path ending in .codex/AGENTS.md", () => {
    expect(CODEX_ADAPTER.symlinkTarget("/home/user")).toBe(
      "/home/user/.codex/AGENTS.md",
    );
  });

  it("globalSubagentsDir returns the global ~/.codex/agents dir", () => {
    expect(CODEX_ADAPTER.globalSubagentsDir("/home/user")).toBe(
      "/home/user/.codex/agents",
    );
  });

  it("globalSubagentFile names the target <slug>.toml", () => {
    expect(
      CODEX_ADAPTER.globalSubagentFile?.("reviewer", "# body").fileName,
    ).toBe("reviewer.toml");
  });

  it("settingsSource returns the canonical codex/config.toml under agentsHome", () => {
    expect(CODEX_ADAPTER.settingsSource("/agents")).toBe(
      "/agents/codex/config.toml",
    );
  });

  it("settingsTarget returns the global ~/.codex/config.toml under homeDir", () => {
    expect(CODEX_ADAPTER.settingsTarget("/home/user")).toBe(
      "/home/user/.codex/config.toml",
    );
  });

  it("globalPolicySource returns null (no global policy surface)", () => {
    expect(CODEX_ADAPTER.globalPolicySource("/agents")).toBeNull();
  });

  it("globalPolicyTarget returns null (no global policy surface)", () => {
    expect(CODEX_ADAPTER.globalPolicyTarget("/home/user")).toBeNull();
  });
});

describe("GEMINI_ADAPTER", () => {
  it("is exported from adapter.ts", () => {
    expect(GEMINI_ADAPTER).toBeDefined();
  });

  it("has name gemini", () => {
    expect(GEMINI_ADAPTER.name).toBe("gemini");
  });

  it("has inline loading strategy", () => {
    expect(GEMINI_ADAPTER.loadingStrategy).toBe("inline");
  });

  it("cacheFile returns path ending in gemini/GEMINI.md", () => {
    expect(GEMINI_ADAPTER.cacheFile("/cache")).toBe("/cache/gemini/GEMINI.md");
  });

  it("symlinkTarget returns path ending in .gemini/GEMINI.md", () => {
    expect(GEMINI_ADAPTER.symlinkTarget("/home/user")).toBe(
      "/home/user/.gemini/GEMINI.md",
    );
  });

  it("globalSubagentsDir returns the global ~/.gemini/agents dir", () => {
    expect(GEMINI_ADAPTER.globalSubagentsDir("/home/user")).toBe(
      "/home/user/.gemini/agents",
    );
  });

  it("globalSubagentFile names the target <slug>.md, allowlist-reduced", () => {
    const source =
      "---\nname: reviewer\ndescription: Reviews the diff\ncolor: purple\n---\n# body\n";
    const file = GEMINI_ADAPTER.globalSubagentFile?.("reviewer", source);
    expect(file?.fileName).toBe("reviewer.md");
    expect(file?.content).not.toContain("color:");
    expect(file?.effort).toBeNull();
  });
});

describe("ANTIGRAVITY_ADAPTER", () => {
  it("is exported from adapter.ts", () => {
    expect(ANTIGRAVITY_ADAPTER).toBeDefined();
  });

  it("has name antigravity", () => {
    expect(ANTIGRAVITY_ADAPTER.name).toBe("antigravity");
  });

  it("has inline loading strategy", () => {
    expect(ANTIGRAVITY_ADAPTER.loadingStrategy).toBe("inline");
  });

  it("cacheFile returns path ending in antigravity/AGENTS.md", () => {
    expect(ANTIGRAVITY_ADAPTER.cacheFile("/cache")).toBe(
      "/cache/antigravity/AGENTS.md",
    );
  });

  it("symlinkTarget returns path ending in .gemini/AGENTS.md", () => {
    expect(ANTIGRAVITY_ADAPTER.symlinkTarget("/home/user")).toBe(
      "/home/user/.gemini/AGENTS.md",
    );
  });

  it("globalSubagentsDir returns the global ~/.gemini/config/agents dir", () => {
    expect(ANTIGRAVITY_ADAPTER.globalSubagentsDir("/home/user")).toBe(
      "/home/user/.gemini/config/agents",
    );
  });

  it("has ownsSettings false and defines settingsMerge", () => {
    expect(ANTIGRAVITY_ADAPTER.ownsSettings).toBe(false);
    expect(ANTIGRAVITY_ADAPTER.settingsMerge).toBeDefined();
  });

  it("globalSubagentFile names the target <slug>/agent.md, allowlist-reduced", () => {
    const source =
      "---\nname: reviewer\ndescription: Reviews the diff\nmainAgent: true\ncolor: purple\n---\n# body\n";
    const file = ANTIGRAVITY_ADAPTER.globalSubagentFile?.("reviewer", source);
    expect(file?.fileName).toBe("reviewer/agent.md");
    expect(file?.content).not.toContain("color:");
    expect(file?.effort).toBeNull();
  });
});
