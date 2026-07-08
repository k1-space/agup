import { describe, it, expect } from "bun:test";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { sync } from "../../src/commands/sync";

function useFixture() {
  const base = mkdtempSync(join(tmpdir(), "agup-global-wiring-"));
  const agentsHome = join(base, "agents");
  mkdirSync(join(agentsHome, "base", "rules"), { recursive: true });
  mkdirSync(join(agentsHome, "base", "subagents"), { recursive: true });
  mkdirSync(join(agentsHome, "codex", "rules"), { recursive: true });
  writeFileSync(join(agentsHome, "base", "instructions.md"), "# base");

  return {
    defaults: {
      agentsHome,
      cacheDir: join(base, "cache"),
      homeDir: join(base, "home"),
      stateDir: join(base, "state"),
    },
    writeSubagent(slug: string, content: string) {
      writeFileSync(join(agentsHome, "base", "subagents", `${slug}.md`), content);
    },
    [Symbol.dispose]() {
      rmSync(base, { recursive: true });
    },
  };
}

describe("sync — Codex subagent effort validation exit code", () => {
  it("sets a non-zero exit code when a subagent effort is invalid for Codex", () => {
    using fix = useFixture();
    process.exitCode = 0;
    fix.writeSubagent(
      "reviewer",
      `---\nname: reviewer\ndescription: Reviews the diff\neffort: extreme\n---\n# body\n`,
    );

    sync(["--agent", "codex"], fix.defaults);

    expect(process.exitCode).toBe(1);
  });

  it("leaves the exit code at zero when every effort is valid for Codex", () => {
    using fix = useFixture();
    process.exitCode = 0;
    fix.writeSubagent(
      "reviewer",
      `---\nname: reviewer\ndescription: Reviews the diff\neffort: high\n---\n# body\n`,
    );

    sync(["--agent", "codex"], fix.defaults);

    expect(process.exitCode).toBe(0);
  });
});
