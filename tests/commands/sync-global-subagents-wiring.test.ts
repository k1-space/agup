import { describe, it, expect } from "bun:test";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  mkdirSync,
  writeFileSync,
} from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { sync } from "../../src/commands/sync";
import { splitFrontmatter } from "../../src/lib/rule";

function useFixture() {
  const base = mkdtempSync(join(tmpdir(), "agup-global-wiring-"));
  process.exitCode = 0;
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
      writeFileSync(
        join(agentsHome, "base", "subagents", `${slug}.md`),
        content,
      );
    },
    [Symbol.dispose]() {
      process.exitCode = 0;
      rmSync(base, { recursive: true });
    },
  };
}

describe("sync — Codex subagent effort validation exit code", () => {
  it("sets a non-zero exit code when a subagent effort is invalid for Codex", () => {
    using fix = useFixture();
    fix.writeSubagent(
      "reviewer",
      `---\nname: reviewer\ndescription: Reviews the diff\neffort: extreme\n---\n# body\n`,
    );

    sync(["--agent", "codex"], fix.defaults);

    expect(process.exitCode).toBe(1);
  });

  it("leaves the exit code at zero when every effort is valid for Codex", () => {
    using fix = useFixture();
    fix.writeSubagent(
      "reviewer",
      `---\nname: reviewer\ndescription: Reviews the diff\neffort: high\n---\n# body\n`,
    );

    sync(["--agent", "codex"], fix.defaults);

    expect(process.exitCode).toBe(0);
  });
});

describe("sync — global subagent materialization", () => {
  it("maps shared metadata to each client's native definition", () => {
    using fix = useFixture();
    fix.writeSubagent(
      "reviewer",
      `---\nname: reviewer\ndescription: Reviews changes\neffort: high\nmodel: sonnet\nmcpServers:\n  docs: docs\n---\n# Review instructions\n`,
    );

    sync([], fix.defaults);

    expect(
      readFileSync(
        join(fix.defaults.homeDir, ".claude", "agents", "reviewer.md"),
        "utf8",
      ),
    ).toContain("mcpServers:");
    const codex = readFileSync(
      join(fix.defaults.homeDir, ".codex", "agents", "reviewer.toml"),
      "utf8",
    );
    expect(codex).toContain('name = "reviewer"');
    expect(codex).toContain('developer_instructions = """');
    const gemini = readFileSync(
      join(fix.defaults.homeDir, ".gemini", "agents", "reviewer.md"),
      "utf8",
    );
    expect(gemini).toContain("mcpServers:");
    expect(gemini).not.toContain("mcp_servers:");
  });

  it("maps target-scoped models and efforts without warning other clients", () => {
    using fix = useFixture();
    fix.writeSubagent(
      "reviewer",
      `---\nname: reviewer\ndescription: Reviews changes\nclaude:\n  effort: high\n  model: inherit\ncodex:\n  effort: high\n  model: gpt-5.6-luna\ngemini:\n  model: gemini-3-flash-preview\n---\n# Review instructions\n`,
    );

    const result = sync([], fix.defaults);

    expect(result.warnings).toEqual([]);
    const claude = readFileSync(
      join(fix.defaults.homeDir, ".claude", "agents", "reviewer.md"),
      "utf8",
    );
    const claudeFrontmatter = splitFrontmatter(claude).frontmatter;
    expect(Bun.YAML.parse(claudeFrontmatter ?? "")).toMatchObject({
      model: "inherit",
      effort: "high",
    });
    expect(
      readFileSync(
        join(fix.defaults.homeDir, ".codex", "agents", "reviewer.toml"),
        "utf8",
      ),
    ).toContain('model = "gpt-5.6-luna"');
    expect(
      readFileSync(
        join(fix.defaults.homeDir, ".gemini", "agents", "reviewer.md"),
        "utf8",
      ),
    ).toContain("model: gemini-3-flash-preview");
  });

  it("rejects a subagent without a name", () => {
    using fix = useFixture();
    fix.writeSubagent("broken", "---\ndescription: Reviews\n---\n# body\n");

    const result = sync(["--agent", "gemini"], fix.defaults);

    expect(result.errors).toContain(
      'subagent "broken": name is required and must contain lowercase letters, numbers, and hyphens only.',
    );
    expect(
      existsSync(join(fix.defaults.homeDir, ".gemini", "agents", "broken.md")),
    ).toBe(false);
  });

  it("rejects a subagent without a description", () => {
    using fix = useFixture();
    fix.writeSubagent("broken", "---\nname: broken\n---\n# body\n");

    const result = sync(["--agent", "gemini"], fix.defaults);

    expect(result.errors).toContain(
      'subagent "broken": description is required and must not be empty.',
    );
    expect(
      existsSync(join(fix.defaults.homeDir, ".gemini", "agents", "broken.md")),
    ).toBe(false);
  });

  it("rejects duplicate canonical subagent names even when filenames differ", () => {
    using fix = useFixture();
    fix.writeSubagent("one", "---\nname: same\ndescription: One\n---\n# one\n");
    fix.writeSubagent("two", "---\nname: same\ndescription: Two\n---\n# two\n");

    const result = sync(["--agent", "codex"], fix.defaults);

    expect(result.errors.join("\n")).toContain('duplicate name "same"');
  });

  it("removes a previously managed subagent deleted from the source", () => {
    using fix = useFixture();
    fix.writeSubagent(
      "reviewer",
      "---\nname: reviewer\ndescription: Reviews\n---\n# body\n",
    );
    sync(["--agent", "gemini"], fix.defaults);
    rmSync(join(fix.defaults.agentsHome, "base", "subagents", "reviewer.md"));

    sync(["--agent", "gemini"], fix.defaults);

    expect(
      existsSync(
        join(fix.defaults.homeDir, ".gemini", "agents", "reviewer.md"),
      ),
    ).toBe(false);
  });

  it("removes a stale target when its source becomes invalid", () => {
    using fix = useFixture();
    fix.writeSubagent(
      "reviewer",
      "---\nname: reviewer\ndescription: Reviews\n---\n# body\n",
    );
    sync(["--agent", "gemini"], fix.defaults);
    fix.writeSubagent(
      "reviewer",
      "---\nname: [unclosed\ndescription: Broken\n---\n# body\n",
    );

    const result = sync(["--agent", "gemini"], fix.defaults);

    expect(result.errors.join("\n")).toContain("frontmatter is invalid YAML");
    expect(
      existsSync(
        join(fix.defaults.homeDir, ".gemini", "agents", "reviewer.md"),
      ),
    ).toBe(false);
  });
});
