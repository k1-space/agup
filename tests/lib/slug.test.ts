import { describe, it, expect } from "bun:test";
import { pathToSlug } from "../../src/lib/slug";

describe("pathToSlug", () => {
  it("replaces slashes and dots with dashes", () => {
    expect(pathToSlug("/Users/k1/workspace/heyflow/monorepo")).toBe(
      "-Users-k1-workspace-heyflow-monorepo",
    );
  });

  it("handles dots in path segments", () => {
    expect(pathToSlug("/Users/k1/workspace/my.project")).toBe("-Users-k1-workspace-my-project");
  });

  it("matches Claude Code projects dir naming", () => {
    expect(pathToSlug("/Users/k1/workspace/lab/agup")).toBe("-Users-k1-workspace-lab-agup");
  });
});
