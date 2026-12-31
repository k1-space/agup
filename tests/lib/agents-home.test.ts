import { describe, it, expect } from "bun:test";
import { homedir } from "os";
import { join } from "path";
import { resolveAgentsHome } from "../../src/lib/agents-home";

function withEnv(value: string | undefined, fn: () => void): void {
  const original = process.env["AGENTS_HOME"];
  if (value === undefined) {
    delete process.env["AGENTS_HOME"];
  } else {
    process.env["AGENTS_HOME"] = value;
  }
  try {
    fn();
  } finally {
    if (original === undefined) {
      delete process.env["AGENTS_HOME"];
    } else {
      process.env["AGENTS_HOME"] = original;
    }
  }
}

describe("resolveAgentsHome", () => {
  it("returns flag value — flag wins over env", () => {
    withEnv("/env/path", () => {
      expect(resolveAgentsHome("/flag/path")).toBe("/flag/path");
    });
  });

  it("returns AGENTS_HOME env when no flag", () => {
    withEnv("/env/path", () => {
      expect(resolveAgentsHome(undefined)).toBe("/env/path");
    });
  });

  it("returns default when neither flag nor env set", () => {
    withEnv(undefined, () => {
      expect(resolveAgentsHome(undefined)).toBe(
        join(homedir(), ".config", "agents"),
      );
    });
  });
});
