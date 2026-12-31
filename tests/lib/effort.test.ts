import { describe, it, expect } from "bun:test";
import { isValidEffort } from "../../src/lib/effort";

describe("isValidEffort", () => {
  it("accepts every value in the Codex reasoning-effort set", () => {
    const codexEfforts = ["none", "minimal", "low", "medium", "high", "xhigh"];
    expect(codexEfforts.every((e) => isValidEffort("codex", e))).toBe(true);
  });

  it("rejects a Claude-only effort for the Codex target", () => {
    expect(isValidEffort("codex", "max")).toBe(false);
  });

  it("accepts every value in the Claude effort set", () => {
    const claudeEfforts = ["low", "medium", "high", "xhigh", "max"];
    expect(claudeEfforts.every((e) => isValidEffort("claude", e))).toBe(true);
  });

  it("accepts any integer for the Claude target", () => {
    expect(isValidEffort("claude", "32000")).toBe(true);
  });

  it("rejects a Codex-only effort for the Claude target", () => {
    expect(isValidEffort("claude", "minimal")).toBe(false);
  });

  it("rejects a value that belongs to no target's set", () => {
    expect(
      isValidEffort("codex", "extreme") || isValidEffort("claude", "extreme"),
    ).toBe(false);
  });
});
