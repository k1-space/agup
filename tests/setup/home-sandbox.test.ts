import { describe, it, expect } from "bun:test";
import { homedir, tmpdir } from "os";

describe("test-process HOME sandbox", () => {
  it("captures the real home before sandboxing", () => {
    expect(process.env["AGUP_REAL_HOME_FOR_TEST_ASSERTION"]).toBeTruthy();
  });

  it("keeps homedir() out of the developer's real home directory", () => {
    expect(homedir()).not.toBe(
      process.env["AGUP_REAL_HOME_FOR_TEST_ASSERTION"],
    );
  });

  it("resolves homedir() under the OS temp root", () => {
    expect(homedir().startsWith(tmpdir())).toBe(true);
  });
});
