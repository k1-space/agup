import { describe, it, expect } from "bun:test";
import { CLAUDE_ADAPTER } from "../../src/lib/adapter";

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

  it("cacheFile returns path containing cacheDir", () => {
    expect(CLAUDE_ADAPTER.cacheFile("/cache")).toContain("/cache");
  });

  it("symlinkTarget returns path containing homeDir", () => {
    expect(CLAUDE_ADAPTER.symlinkTarget("/home/user")).toContain("/home/user");
  });

  it("settingsSource returns null", () => {
    const result = CLAUDE_ADAPTER.settingsSource("/agents");
    expect(result).toBeNull();
  });

  it("settingsTarget returns null", () => {
    const result = CLAUDE_ADAPTER.settingsTarget("/home/user");
    expect(result).toBeNull();
  });

  it("cacheFile contains the cacheDir argument", () => {
    expect(CLAUDE_ADAPTER.cacheFile("/my/cache")).toContain("/my/cache");
  });

  it("symlinkTarget contains the homeDir argument", () => {
    expect(CLAUDE_ADAPTER.symlinkTarget("/home/bob")).toContain("/home/bob");
  });
});
