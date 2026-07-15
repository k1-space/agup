import { describe, it, expect } from "bun:test";
import { resolveOutputRoot } from "../../src/lib/output-root";

function withEnv(value: string | undefined, fn: () => void): void {
  const original = process.env["AGUP_OUT"];
  if (value === undefined) {
    delete process.env["AGUP_OUT"];
  } else {
    process.env["AGUP_OUT"] = value;
  }
  try {
    fn();
  } finally {
    if (original === undefined) {
      delete process.env["AGUP_OUT"];
    } else {
      process.env["AGUP_OUT"] = original;
    }
  }
}

describe("resolveOutputRoot", () => {
  it("returns flag value — flag wins over env", () => {
    withEnv("/env/out", () => {
      expect(resolveOutputRoot("/flag/out")).toBe("/flag/out");
    });
  });

  it("returns AGUP_OUT env when no flag", () => {
    withEnv("/env/out", () => {
      expect(resolveOutputRoot(undefined)).toBe("/env/out");
    });
  });

  it("returns undefined when neither flag nor env set", () => {
    withEnv(undefined, () => {
      expect(resolveOutputRoot(undefined)).toBeUndefined();
    });
  });
});
