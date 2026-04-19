import { describe, it, expect } from "bun:test";
import { CLAUDE_ADAPTER, ADAPTERS } from "../../src/lib/adapter";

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

  it("cacheFile returns non-empty string", () => {
    expect(CLAUDE_ADAPTER.cacheFile("/cache")).toBeTruthy();
  });

  it("symlinkTarget returns non-empty string", () => {
    expect(CLAUDE_ADAPTER.symlinkTarget("/home/user")).toBeTruthy();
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

describe("ADAPTERS", () => {
  it("contains CLAUDE_ADAPTER", () => {
    expect(ADAPTERS).toContain(CLAUDE_ADAPTER);
  });
});
