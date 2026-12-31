import { describe, it, expect } from "bun:test";
import { transformGeminiSubagent } from "../../src/lib/subagent-gemini";
import { splitFrontmatter } from "../../src/lib/rule";

function parsedFrontmatter(markdown: string): unknown {
  const { frontmatter } = splitFrontmatter(markdown);
  return frontmatter === null ? {} : Bun.YAML.parse(frontmatter);
}

describe("transformGeminiSubagent", () => {
  it("keeps allowlisted keys and strips every unrecognized key", () => {
    const source = `---
name: reviewer
description: Reviews the diff
timeout_mins: 5
color: purple
internal_notes: ignore me
---
# body`;

    const { content } = transformGeminiSubagent(source, "reviewer");

    expect(parsedFrontmatter(content)).toEqual({
      name: "reviewer",
      description: "Reviews the diff",
      timeout_mins: 5,
    });
  });

  it("preserves the body verbatim as the system prompt", () => {
    const source = `---
name: reviewer
description: Reviews the diff
color: purple
---
# Reviewer

Do the thing.
`;

    const { content } = transformGeminiSubagent(source, "reviewer");

    expect(splitFrontmatter(content).body).toBe(
      "# Reviewer\n\nDo the thing.\n",
    );
  });

  it("drops an allowlisted key whose value has the wrong type", () => {
    const source = `---
name: reviewer
description: Reviews the diff
tools: read-only
---
# body`;

    const { content, warnings } = transformGeminiSubagent(source, "reviewer");

    expect(parsedFrontmatter(content)).toEqual({
      name: "reviewer",
      description: "Reviews the diff",
    });
    expect(warnings).toContain(
      'Gemini subagent "reviewer": frontmatter field "tools" has an invalid value and was dropped.',
    );
  });

  it("drops name when it is not a valid slug", () => {
    const source = `---
name: Reviewer Bot
description: Reviews the diff
---
# body`;

    const { content } = transformGeminiSubagent(source, "reviewer");

    expect(parsedFrontmatter(content)).toEqual({
      description: "Reviews the diff",
    });
  });

  it("warns naming the subagent and the dropped non-allowlisted key", () => {
    const source = `---
name: reviewer
description: Reviews the diff
effort: high
---
# body`;

    const { warnings } = transformGeminiSubagent(source, "reviewer");

    expect(warnings).toEqual([
      `Gemini subagent "reviewer": frontmatter field "effort" is not supported by Gemini and was dropped.`,
    ]);
  });

  it("emits no warnings for a subagent whose frontmatter is entirely allowlisted", () => {
    const source = `---
name: reviewer
description: Reviews the diff
---
# body`;

    const { warnings } = transformGeminiSubagent(source, "reviewer");

    expect(warnings).toEqual([]);
  });

  it("keeps the direct allowlist fields kind, display_name, and mcp_servers", () => {
    const source = `---
name: reviewer
description: Reviews the diff
kind: local
display_name: Review agent
mcp_servers:
  docs: docs
---
# body
`;

    const { content, warnings } = transformGeminiSubagent(source, "reviewer");

    expect(parsedFrontmatter(content)).toEqual({
      name: "reviewer",
      description: "Reviews the diff",
      kind: "local",
      display_name: "Review agent",
      mcp_servers: { docs: "docs" },
    });
    expect(warnings).toEqual([]);
  });
});
