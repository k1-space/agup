import { describe, it, expect } from "bun:test";
import { transformAntigravitySubagent } from "../../src/lib/subagent-antigravity";
import { splitFrontmatter } from "../../src/lib/rule";

function parsedFrontmatter(markdown: string): unknown {
  const { frontmatter } = splitFrontmatter(markdown);
  return frontmatter === null ? {} : Bun.YAML.parse(frontmatter);
}

describe("transformAntigravitySubagent", () => {
  it("keeps allowlisted keys including mainAgent and subagent and strips unrecognized keys", () => {
    const source = `---
name: reviewer
description: Reviews the diff
mainAgent: true
subagent: false
hidden: false
inheritMcp: true
commandExecutionPolicy: auto
color: purple
internal_notes: ignore me
---
# body`;

    const { content } = transformAntigravitySubagent(source, "reviewer");

    expect(parsedFrontmatter(content)).toEqual({
      name: "reviewer",
      description: "Reviews the diff",
      mainAgent: true,
      subagent: false,
      hidden: false,
      inheritMcp: true,
      commandExecutionPolicy: "auto",
    });
  });

  it("preserves body verbatim as system prompt", () => {
    const source = `---
name: reviewer
description: Reviews the diff
mainAgent: true
---
# Reviewer

Do the thing.
`;

    const { content } = transformAntigravitySubagent(source, "reviewer");

    expect(splitFrontmatter(content).body).toBe(
      "# Reviewer\n\nDo the thing.\n",
    );
  });

  it("drops an allowlisted key whose value has the wrong type", () => {
    const source = `---
name: reviewer
description: Reviews the diff
mainAgent: not-a-boolean
---
# body`;

    const { content, warnings } = transformAntigravitySubagent(
      source,
      "reviewer",
    );

    expect(parsedFrontmatter(content)).toEqual({
      name: "reviewer",
      description: "Reviews the diff",
    });
    expect(warnings).toContain(
      'Antigravity subagent "reviewer": frontmatter field "mainAgent" has an invalid value and was dropped.',
    );
  });

  it("applies target-scoped antigravity overrides", () => {
    const source = `---
name: reviewer
description: Reviews the diff
mainAgent: false
antigravity:
  mainAgent: true
  model: gemini-3.7-flash
---
# body`;

    const { content, warnings } = transformAntigravitySubagent(
      source,
      "reviewer",
    );

    expect(parsedFrontmatter(content)).toEqual({
      name: "reviewer",
      description: "Reviews the diff",
      mainAgent: true,
      model: "gemini-3.7-flash",
    });
    expect(warnings).toEqual([]);
  });

  it("warns when unrecognized target fields are encountered", () => {
    const source = `---
name: reviewer
description: Reviews the diff
antigravity:
  unknownField: true
---
# body`;

    const { warnings } = transformAntigravitySubagent(source, "reviewer");

    expect(warnings).toEqual([
      'Antigravity subagent "reviewer": target field "unknownField" is not supported by Antigravity and was dropped.',
    ]);
  });
});
