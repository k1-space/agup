import { describe, it, expect } from "bun:test";
import { CLAUDE_ADAPTER, ADAPTERS } from "../../src/lib/adapter";

describe("ADAPTERS", () => {
  it("contains CLAUDE_ADAPTER", () => {
    expect(ADAPTERS).toContain(CLAUDE_ADAPTER);
  });
});
