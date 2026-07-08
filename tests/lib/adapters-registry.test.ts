import { describe, it, expect } from "bun:test";
import { CLAUDE_ADAPTER, CODEX_ADAPTER, GEMINI_ADAPTER, ADAPTERS } from "../../src/lib/adapter";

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
    expect(CODEX_ADAPTER.symlinkTarget("/home/user")).toBe("/home/user/.codex/AGENTS.md");
  });

  it("subagentsTargetDir is null — Codex subagents are global, not workspace-local", () => {
    expect(CODEX_ADAPTER.subagentsTargetDir("/proj")).toBeNull();
  });

  it("globalSubagentsDir returns the global ~/.codex/agents dir", () => {
    expect(CODEX_ADAPTER.globalSubagentsDir("/home/user")).toBe("/home/user/.codex/agents");
  });

  it("globalSubagentFile names the target <slug>.toml", () => {
    expect(CODEX_ADAPTER.globalSubagentFile?.("reviewer", "# body").fileName).toBe("reviewer.toml");
  });

  it("settingsSource returns the canonical codex/config.toml under agentsHome", () => {
    expect(CODEX_ADAPTER.settingsSource("/agents")).toBe("/agents/codex/config.toml");
  });

  it("settingsTarget returns the global ~/.codex/config.toml under homeDir", () => {
    expect(CODEX_ADAPTER.settingsTarget("/home/user")).toBe("/home/user/.codex/config.toml");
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
    expect(GEMINI_ADAPTER.symlinkTarget("/home/user")).toBe("/home/user/.gemini/GEMINI.md");
  });

  it("subagentsTargetDir returns the workspace .gemini/agents dir under projectRoot", () => {
    expect(GEMINI_ADAPTER.subagentsTargetDir("/proj")).toBe("/proj/.gemini/agents");
  });

  it("globalSubagentsDir is null — Gemini subagents are workspace-local", () => {
    expect(GEMINI_ADAPTER.globalSubagentsDir("/home/user")).toBeNull();
  });
});
