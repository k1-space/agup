import { describe, it, expect } from "bun:test";
import { describeDrift, formatSettingPath } from "../../src/lib/drift-text";
import type { SettingDrift } from "../../src/lib/settings-sync-plan";

function drift(
  kind: SettingDrift["kind"],
  overrides: Partial<SettingDrift> = {},
): SettingDrift {
  return {
    kind,
    path: ["model"],
    sourceValue: undefined,
    agentValue: undefined,
    mustMatchSource: false,
    ...overrides,
  };
}

describe("describeDrift", () => {
  it("describes a changed setting", () => {
    expect(
      describeDrift(
        drift("changed", { agentValue: "haiku", sourceValue: "opus" }),
      ),
    ).toBe(
      'model was changed outside agup; source value restored. Old: "haiku". New: "opus".',
    );
  });

  it("names the entries that got in or out of a list that must match the source", () => {
    expect(
      describeDrift(
        drift("changed", {
          path: ["permissions", "allow"],
          sourceValue: ["Read", "Edit"],
          agentValue: ["Read", "Bash(rm:*)", "Read"],
          mustMatchSource: true,
        }),
      ),
    ).toBe(
      'permissions.allow was changed outside agup; source value restored. Outside change: added "Bash(rm:*)", "Read"; removed "Edit".',
    );
  });

  it("says so when such a list was only reordered", () => {
    expect(
      describeDrift(
        drift("changed", {
          path: ["permissions", "allow"],
          sourceValue: ["Read", "Edit"],
          agentValue: ["Edit", "Read"],
          mustMatchSource: true,
        }),
      ),
    ).toContain("entries reordered");
  });

  it("describes a removed setting", () => {
    expect(describeDrift(drift("removed", { sourceValue: "opus" }))).toBe(
      'model was removed outside agup; source value restored. Old: not set. New: "opus".',
    );
  });

  it("describes a setting added where the source must match", () => {
    expect(
      describeDrift(
        drift("added", {
          path: ["sandbox", "enabled"],
          agentValue: false,
          mustMatchSource: true,
        }),
      ),
    ).toBe("sandbox.enabled was added outside agup; removed. Old: false.");
  });

  it("describes a changed setting that is kept after the source dropped it", () => {
    expect(
      describeDrift(drift("droppedAndChanged", { agentValue: "haiku" })),
    ).toBe(
      'model is no longer in the source but was changed outside agup; kept. Value: "haiku".',
    );
  });

  it("describes a changed setting that is removed after the source dropped it", () => {
    expect(
      describeDrift(
        drift("droppedAndChanged", {
          path: ["sandbox", "enabled"],
          agentValue: false,
          mustMatchSource: true,
        }),
      ),
    ).toBe(
      "sandbox.enabled is no longer in the source but was changed outside agup; removed. Old: false.",
    );
  });

  it("describes a removed file", () => {
    expect(describeDrift({ kind: "fileRemoved" })).toBe(
      "the file was removed outside agup; written again.",
    );
  });

  it.each(["changed", "removed", "droppedAndChanged"] as const)(
    "names an environment variable without its values when %s",
    (kind) => {
      const text = describeDrift(
        drift(kind, {
          path: ["env", "TOKEN"],
          agentValue: "secret",
          sourceValue: "secret",
        }),
      );

      expect(text).toMatch(/^env\.TOKEN (?!.*secret)/);
    },
  );

  it("hides the values when env as a whole was replaced", () => {
    expect(
      describeDrift(
        drift("changed", {
          path: ["env"],
          agentValue: "secret",
          sourceValue: { TOKEN: "secret" },
        }),
      ),
    ).not.toContain("secret");
  });
});

describe("formatSettingPath", () => {
  it("quotes a name that contains a dot", () => {
    expect(
      formatSettingPath(["modelSettings", "claude-opus-5.6", "effort"]),
    ).toBe('modelSettings["claude-opus-5.6"].effort');
  });
});
