import { describe, it, expect, afterEach } from "bun:test";
import { homedir } from "os";
import { join } from "path";
import { resolveAgentsHome } from "../../src/lib/agents-home";

const ORIGINAL_ENV = process.env["AGENTS_HOME"];

afterEach(() => {
  if (ORIGINAL_ENV === undefined) {
    delete process.env["AGENTS_HOME"];
  } else {
    process.env["AGENTS_HOME"] = ORIGINAL_ENV;
  }
});

describe("resolveAgentsHome", () => {
  it("returns flag value when provided", () => {
    process.env["AGENTS_HOME"] = "/env/path";
    expect(resolveAgentsHome("/flag/path")).toBe("/flag/path");
  });

  it("returns AGENTS_HOME env when no flag", () => {
    process.env["AGENTS_HOME"] = "/env/path";
    expect(resolveAgentsHome(undefined)).toBe("/env/path");
  });

  it("returns default when neither flag nor env set", () => {
    delete process.env["AGENTS_HOME"];
    expect(resolveAgentsHome(undefined)).toBe(join(homedir(), ".config", "agents"));
  });

  it("flag takes priority over env", () => {
    process.env["AGENTS_HOME"] = "/env/path";
    expect(resolveAgentsHome("/flag/path")).toBe("/flag/path");
  });
});
