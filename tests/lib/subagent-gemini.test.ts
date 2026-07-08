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

    const out = transformGeminiSubagent(source);

    expect(parsedFrontmatter(out)).toEqual({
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

    const out = transformGeminiSubagent(source);

    expect(splitFrontmatter(out).body).toBe("# Reviewer\n\nDo the thing.\n");
  });

  it("drops an allowlisted key whose value has the wrong type", () => {
    const source = `---
name: reviewer
description: Reviews the diff
tools: read-only
---
# body`;

    const out = transformGeminiSubagent(source);

    expect(parsedFrontmatter(out)).toEqual({
      name: "reviewer",
      description: "Reviews the diff",
    });
  });

  it("drops name when it is not a valid slug", () => {
    const source = `---
name: Reviewer Bot
description: Reviews the diff
---
# body`;

    const out = transformGeminiSubagent(source);

    expect(parsedFrontmatter(out)).toEqual({ description: "Reviews the diff" });
  });
});
