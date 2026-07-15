import { describe, it, expect } from "bun:test";
import { formatVersion } from "../src/lib/version";

describe("formatVersion", () => {
  it("prints plain semver when the describe string is an exact clean tag", () => {
    const result = formatVersion("0.2.1", "v0.2.1");

    expect(result).toBe("0.2.1");
  });

  it("appends the describe suffix when the build is ahead of the last tag", () => {
    const result = formatVersion("0.2.1", "v0.2.1-3-gabc1234");

    expect(result).toBe("0.2.1 (v0.2.1-3-gabc1234)");
  });

  it("appends the describe suffix when the tree is dirty at an exact tag", () => {
    const result = formatVersion("0.2.1", "v0.2.1-dirty");

    expect(result).toBe("0.2.1 (v0.2.1-dirty)");
  });

  it("appends the describe suffix when there is no reachable tag", () => {
    const result = formatVersion("0.2.1", "abc1234");

    expect(result).toBe("0.2.1 (abc1234)");
  });

  it("appends the describe suffix when the describe string is unavailable", () => {
    const result = formatVersion("0.2.1", "unknown");

    expect(result).toBe("0.2.1 (unknown)");
  });
});
