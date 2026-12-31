import { describe, it, expect } from "bun:test";
import { transformCodexSubagent } from "../../src/lib/subagent-codex";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parse(toml: string): Record<string, unknown> {
  const parsed: unknown = Bun.TOML.parse(toml);
  if (!isRecord(parsed)) throw new Error("expected TOML table");
  return parsed;
}

// Bun.TOML.parse keeps the newline immediately after the opening `"""` that a
// spec-compliant parser (codex's Rust toml crate) trims; strip one to compare
// against the source body codex actually loads.
function bodyOf(toml: string): string {
  const value = parse(toml)["developer_instructions"];
  if (typeof value !== "string")
    throw new Error("developer_instructions missing");
  return value.startsWith("\n") ? value.slice(1) : value;
}

describe("transformCodexSubagent", () => {
  it("maps frontmatter to codex TOML fields with the body as developer_instructions", () => {
    const source = `---
name: reviewer
description: Reviews the diff
effort: high
model: gpt-5
---
# Reviewer

Do the thing.
`;

    const { content } = transformCodexSubagent(source, "reviewer");

    expect(parse(content)).toMatchObject({
      name: "reviewer",
      description: "Reviews the diff",
      model_reasoning_effort: "high",
      model: "gpt-5",
    });
  });

  it("puts the markdown body verbatim into developer_instructions", () => {
    const source = `---
name: reviewer
description: Reviews the diff
---
# Reviewer

Do the thing.
`;

    const { content } = transformCodexSubagent(source, "reviewer");

    expect(bodyOf(content)).toBe("# Reviewer\n\nDo the thing.\n");
  });

  it("prefers codex-effort over effort", () => {
    const source = `---
name: reviewer
description: Reviews the diff
effort: medium
codex-effort: xhigh
---
# body
`;

    const { content } = transformCodexSubagent(source, "reviewer");

    expect(parse(content)["model_reasoning_effort"]).toBe("xhigh");
  });

  it("prefers codex-model over model", () => {
    const source = `---
name: reviewer
description: Reviews the diff
model: gpt-5
codex-model: gpt-5-codex
---
# body
`;

    const { content } = transformCodexSubagent(source, "reviewer");

    expect(parse(content)["model"]).toBe("gpt-5-codex");
  });

  it("omits model_reasoning_effort when neither effort key is present", () => {
    const source = `---
name: reviewer
description: Reviews the diff
---
# body
`;

    const { content } = transformCodexSubagent(source, "reviewer");

    expect(parse(content)).not.toHaveProperty("model_reasoning_effort");
  });

  it("falls back to the slug when name frontmatter is absent", () => {
    const source = `---
description: Reviews the diff
---
# body
`;

    const { content } = transformCodexSubagent(source, "reviewer");

    expect(parse(content)["name"]).toBe("reviewer");
  });

  it("round-trips a body containing backslashes and quotes through Bun.TOML.parse", () => {
    const body = '# Reviewer\n\nUse a \\d regex and a "quoted" phrase.\n';
    const source = `---\nname: reviewer\ndescription: Reviews the diff\n---\n${body}`;

    const { content } = transformCodexSubagent(source, "reviewer");

    expect(bodyOf(content)).toBe(body);
  });

  it("surfaces the resolved effort tagged for the codex target", () => {
    const source = `---
name: reviewer
description: Reviews the diff
effort: extreme
---
# body
`;

    const { effort } = transformCodexSubagent(source, "reviewer");

    expect(effort).toEqual({ target: "codex", value: "extreme" });
  });

  it("reports no effort to validate when neither effort key is present", () => {
    const source = `---
name: reviewer
description: Reviews the diff
---
# body
`;

    const { effort } = transformCodexSubagent(source, "reviewer");

    expect(effort).toBeNull();
  });

  it("warns naming the subagent and the dropped unmapped key", () => {
    const source = `---
name: reviewer
description: Reviews the diff
tools: [read]
---
# body
`;

    const { warnings } = transformCodexSubagent(source, "reviewer");

    expect(warnings).toEqual([
      `Codex subagent "reviewer": frontmatter field "tools" is not supported by Codex and was dropped.`,
    ]);
  });

  it("emits no warnings for a subagent whose frontmatter is entirely mapped", () => {
    const source = `---
name: reviewer
description: Reviews the diff
codex-effort: high
codex-model: gpt-5-codex
---
# body
`;

    const { warnings } = transformCodexSubagent(source, "reviewer");

    expect(warnings).toEqual([]);
  });

  it("warns when a codex-scoped field is not mapped", () => {
    const source = `---
name: reviewer
description: Reviews the diff
codex:
  name: codex-specific-name
  codex: unsupported
  mystery: value
---
# body
`;

    const { warnings } = transformCodexSubagent(source, "reviewer");

    expect(warnings).toEqual([
      `Codex subagent "reviewer": target field "name" is not supported by Codex and was dropped.`,
      `Codex subagent "reviewer": target field "codex" is not supported by Codex and was dropped.`,
      `Codex subagent "reviewer": target field "mystery" is not supported by Codex and was dropped.`,
    ]);
  });
});
