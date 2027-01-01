import { describe, it, expect } from "bun:test";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "fs";
import { dirname, join } from "path";
import { tmpdir } from "os";
import { runSync } from "../../src/lib/sync";

const LEFTOVER = "left behind by an agup that still supported Gemini CLI\n";

function write(path: string, content: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

// A machine where an older agup delivered to Gemini CLI, and a policy file in
// Gemini CLI's format for Antigravity: the files are on disk, the manifest
// lists them, and the source tree still has what they came from.
function makeFixture() {
  const root = mkdtempSync(join(tmpdir(), "agup-gemini-leftovers-"));
  const agentsHome = join(root, "agents");
  const homeDir = join(root, "home");
  const cacheDir = join(root, "cache");
  const stateDir = join(root, "state");

  write(join(agentsHome, "base", "instructions.md"), "# base\n");
  write(join(agentsHome, "base", "rules", "style.md"), "# style\n");
  write(join(agentsHome, "base", "hooks", "rtk.sh"), "#!/bin/sh\n");
  write(
    join(agentsHome, "base", "subagents", "reviewer.md"),
    "---\nname: reviewer\ndescription: Reviews\n---\n# body\n",
  );
  write(join(agentsHome, "gemini", "instructions.md"), "# gemini\n");
  write(join(agentsHome, "gemini", "settings.json"), "{}");
  write(join(agentsHome, "gemini", "policies", "agup.toml"), "# policy\n");
  write(join(agentsHome, "antigravity", "policies", "agup.toml"), "# policy\n");

  const geminiDir = join(homeDir, ".gemini");
  const cacheFile = join(cacheDir, "gemini", "GEMINI.md");
  const link = join(geminiDir, "GEMINI.md");
  const files = [
    cacheFile,
    join(geminiDir, "settings.json"),
    join(geminiDir, "agents", "reviewer.md"),
    join(geminiDir, "agents", "dropped-from-source.md"),
    join(geminiDir, "hooks", "rtk.sh"),
    join(geminiDir, "policies", "agup.toml"),
    join(geminiDir, "policies", "agup-antigravity.toml"),
  ];
  for (const file of files) write(file, LEFTOVER);
  symlinkSync(cacheFile, link);
  write(
    join(stateDir, "managed-files.json"),
    JSON.stringify({ files: [...files, link] }),
  );

  return {
    files,
    link,
    cacheFile,
    config: {
      agentsHome,
      homeDir,
      cacheDir,
      stateDir,
      dryRun: false,
      force: false,
      agents: new Array<string>(),
      now: "2026-01-01T00:00:00.000Z",
    },
    [Symbol.dispose]() {
      rmSync(root, { recursive: true });
    },
  };
}

describe("runSync — files left behind by Gemini CLI support", () => {
  it("leaves every leftover file as it was", () => {
    using fix = makeFixture();

    runSync(fix.config);

    expect(
      fix.files.map((file) => [
        file,
        lstatSync(file, { throwIfNoEntry: false })
          ? readFileSync(file, "utf8")
          : "deleted",
      ]),
    ).toEqual(fix.files.map((file) => [file, LEFTOVER]));
  });

  it("leaves the leftover instructions symlink as it was", () => {
    using fix = makeFixture();

    runSync(fix.config);

    expect(readlinkSync(fix.link)).toBe(fix.cacheFile);
  });

  it("reports nothing about leftovers the manifest still lists", () => {
    using fix = makeFixture();

    const { errors, warnings, skipped, changed } = runSync(fix.config);

    const leftovers = [...fix.files, fix.link];
    expect({
      errors,
      warnings,
      skipped,
      changed: changed.filter((target) => leftovers.includes(target)),
    }).toEqual({ errors: [], warnings: [], skipped: [], changed: [] });
  });
});
