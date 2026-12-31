import { describe, it, expect } from "bun:test";
import { sync, SyncArgError } from "../../src/commands/sync";

describe("sync — unrecognized arguments", () => {
  it("rejects an unknown long option", () => {
    expect(() => sync(["--bogus"])).toThrow(
      "unknown option '--bogus' (see 'agup sync --help')",
    );
  });

  it("rejects an unknown short option", () => {
    expect(() => sync(["-x"])).toThrow(
      "unknown option '-x' (see 'agup sync --help')",
    );
  });

  it("rejects a stray positional argument", () => {
    expect(() => sync(["stray"])).toThrow(
      "unexpected argument 'stray' (see 'agup sync --help')",
    );
  });

  it("hints --help when the stray positional is 'help'", () => {
    expect(() => sync(["help"])).toThrow(
      "unexpected argument 'help' — did you mean '--help'? (see 'agup sync --help')",
    );
  });

  it("throws SyncArgError for an unrecognized token", () => {
    expect(() => sync(["help"])).toThrow(SyncArgError);
  });
});
