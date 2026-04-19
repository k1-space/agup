import { describe, it, expect } from "bun:test";
import { CLAUDE_ADAPTER, ADAPTERS } from "../../src/lib/adapter";

describe("CLAUDE_ADAPTER", () => {
  it("has non-empty name", () => {
    expect(CLAUDE_ADAPTER.name.length).toBeGreaterThan(0);
  });

  it("baseInstructionsPath returns non-empty string", () => {
    expect(CLAUDE_ADAPTER.baseInstructionsPath("/agents")).toBeTruthy();
  });

  it("extensionInstructionsPath returns string or null", () => {
    const result = CLAUDE_ADAPTER.extensionInstructionsPath("/agents");
    expect(result === null || typeof result === "string").toBe(true);
  });

  it("baseRulesDir returns non-empty string", () => {
    expect(CLAUDE_ADAPTER.baseRulesDir("/agents")).toBeTruthy();
  });

  it("agentRulesDir returns string or null", () => {
    const result = CLAUDE_ADAPTER.agentRulesDir("/agents");
    expect(result === null || typeof result === "string").toBe(true);
  });

  it("cacheFile returns non-empty string", () => {
    expect(CLAUDE_ADAPTER.cacheFile("/cache")).toBeTruthy();
  });

  it("symlinkTarget returns non-empty string", () => {
    expect(CLAUDE_ADAPTER.symlinkTarget("/home/user")).toBeTruthy();
  });

  it("settingsSource returns string or null", () => {
    const result = CLAUDE_ADAPTER.settingsSource("/agents");
    expect(result === null || typeof result === "string").toBe(true);
  });

  it("settingsTarget returns string or null", () => {
    const result = CLAUDE_ADAPTER.settingsTarget("/home/user");
    expect(result === null || typeof result === "string").toBe(true);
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
