import { describe, it, expect } from "bun:test";
import { spawnSync } from "child_process";
import { join } from "path";

const bin = join(import.meta.dir, "../bin/agup");

describe("agup smoke", () => {
  it("--version exits 0 and prints version", () => {
    const result = spawnSync(bin, ["--version"]);
    expect(result.status).toBe(0);
    expect(result.stdout.toString().trim()).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("unknown command exits nonzero", () => {
    const result = spawnSync(bin, ["notacommand"]);
    expect(result.status).not.toBe(0);
  });

  it("--help exits 0", () => {
    const result = spawnSync(bin, ["--help"]);
    expect(result.status).toBe(0);
    expect(result.stdout.toString()).toContain("sync");
  });
});
