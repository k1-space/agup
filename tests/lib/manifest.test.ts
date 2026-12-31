import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import {
  readManifest,
  writeManifest,
  addToManifest,
} from "../../src/lib/manifest";
import { ParseError } from "../../src/lib/fs";

function useTmpDir() {
  const dir = mkdtempSync(join(tmpdir(), "agup-test-"));
  return {
    dir,
    [Symbol.dispose]() {
      rmSync(dir, { recursive: true });
    },
  };
}

describe("manifest", () => {
  it("returns empty manifest when file absent", () => {
    using tmp = useTmpDir();
    expect(readManifest(join(tmp.dir, "managed-files.json"))).toEqual({
      files: [],
    });
  });

  it("round-trips write + read", () => {
    using tmp = useTmpDir();
    const p = join(tmp.dir, "managed-files.json");
    writeManifest(p, { files: ["/a", "/b"] });
    expect(readManifest(p).files).toEqual(["/a", "/b"]);
  });

  it("addToManifest dedupes entries", () => {
    using tmp = useTmpDir();
    const p = join(tmp.dir, "managed-files.json");
    addToManifest(p, "/a");
    addToManifest(p, "/a");
    addToManifest(p, "/b");
    expect(readManifest(p).files).toEqual(["/a", "/b"]);
  });

  it("corrupt manifest raises a contextful ParseError, not a raw SyntaxError", () => {
    using tmp = useTmpDir();
    const p = join(tmp.dir, "managed-files.json");
    writeFileSync(p, "not json");
    expect(() => readManifest(p)).toThrow(ParseError);
  });
});
