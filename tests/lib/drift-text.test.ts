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
      'model changed since the last sync; source value restored. Old: "haiku". New: "opus".',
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
      'permissions.allow changed since the last sync; source value restored. Entries: added "Bash(rm:*)", "Read"; removed "Edit".',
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
    ).toContain("reordered");
  });

  it("describes a removed setting", () => {
    expect(describeDrift(drift("removed", { sourceValue: "opus" }))).toBe(
      'model was removed since the last sync; source value restored. Old: not set. New: "opus".',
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
    ).toBe(
      "sandbox.enabled was added since the last sync; removed. Old: false.",
    );
  });

  it("describes a changed setting that is kept after the source dropped it", () => {
    expect(
      describeDrift(drift("droppedAndChanged", { agentValue: "haiku" })),
    ).toBe(
      'model is no longer in the source but changed since the last sync; kept. Value: "haiku".',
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
      "sandbox.enabled is no longer in the source but changed since the last sync; removed. Old: false.",
    );
  });

  it("describes a removed file", () => {
    expect(describeDrift({ kind: "fileRemoved" })).toBe(
      "the file was removed since the last sync; written again.",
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

  it.each(["changed", "removed", "added", "droppedAndChanged"] as const)(
    "hides values under nested env paths when %s",
    (kind) => {
      const text = describeDrift(
        drift(kind, {
          path: ["mcp_servers", "github", "env", "TOKEN"],
          agentValue: "secret",
          sourceValue: "secret",
          mustMatchSource: kind === "added",
        }),
      );

      expect(text).toMatch(/^mcp_servers\.github\.env\.TOKEN (?!.*secret)/);
    },
  );

  it.each(["changed", "removed", "added", "droppedAndChanged"] as const)(
    "hides values when a nested env table as a whole is %s",
    (kind) => {
      const text = describeDrift(
        drift(kind, {
          path: ["mcp_servers", "github", "env"],
          agentValue: { TOKEN: "secret" },
          sourceValue: { TOKEN: "secret" },
          mustMatchSource: kind === "added",
        }),
      );

      expect(text).toMatch(/^mcp_servers\.github\.env (?!.*secret)/);
    },
  );

  it.each(["changed", "removed", "added", "droppedAndChanged"] as const)(
    "hides values under shell_environment_policy.set when %s",
    (kind) => {
      const text = describeDrift(
        drift(kind, {
          path: ["shell_environment_policy", "set", "TOKEN"],
          agentValue: "secret",
          sourceValue: "secret",
          mustMatchSource: kind === "added",
        }),
      );

      expect(text).toMatch(
        /^shell_environment_policy\.set\.TOKEN (?!.*secret)/,
      );
    },
  );

  it.each(["changed", "removed", "added", "droppedAndChanged"] as const)(
    "hides values when shell_environment_policy.set as a whole is %s",
    (kind) => {
      const text = describeDrift(
        drift(kind, {
          path: ["shell_environment_policy", "set"],
          agentValue: { TOKEN: "secret" },
          sourceValue: { TOKEN: "secret" },
          mustMatchSource: kind === "added",
        }),
      );

      expect(text).toMatch(/^shell_environment_policy\.set (?!.*secret)/);
    },
  );

  it.each(["changed", "removed", "added", "droppedAndChanged"] as const)(
    "hides values when shell_environment_policy as a whole is %s",
    (kind) => {
      const text = describeDrift(
        drift(kind, {
          path: ["shell_environment_policy"],
          agentValue: { set: { TOKEN: "secret" } },
          sourceValue: { set: { TOKEN: "secret" } },
          mustMatchSource: kind === "added",
        }),
      );

      expect(text).toMatch(/^shell_environment_policy (?!.*secret)/);
    },
  );

  it("shows values for non-secret shell_environment_policy siblings", () => {
    expect(
      describeDrift(
        drift("changed", {
          path: ["shell_environment_policy", "inherit"],
          agentValue: "all",
          sourceValue: "core",
        }),
      ),
    ).toBe(
      'shell_environment_policy.inherit changed since the last sync; source value restored. Old: "all". New: "core".',
    );
  });

  it.each([
    [["mcp_servers", "gh", "http_headers", "Authorization"]],
    [["model_providers", "custom", "http_headers", "Authorization"]],
    [["model_providers", "custom", "experimental_bearer_token"]],
    [["otel", "exporter", "otlp", "headers", "Authorization"]],
    [["otel", "trace_exporter", "otlp-http", "headers", "A"]],
  ])("hides token values at %j", (path) => {
    const text = describeDrift(
      drift("changed", {
        path,
        agentValue: "Bearer LIVE",
        sourceValue: "Bearer SRC",
      }),
    );

    expect(text).not.toContain("Bearer");
  });

  it("hides values when a parent table containing env is replaced by a scalar", () => {
    const text = describeDrift(
      drift("changed", {
        path: ["mcp_servers", "gh"],
        agentValue: false,
        sourceValue: { command: "npx", env: { TOKEN: "secret-tok" } },
      }),
    );

    expect(text).not.toContain("secret-tok");
  });

  it("hides values when an ancestor table contains otel exporter headers", () => {
    const text = describeDrift(
      drift("changed", {
        path: ["otel"],
        agentValue: false,
        sourceValue: {
          exporter: {
            otlp: { headers: { Authorization: "Bearer secret-otel" } },
          },
        },
      }),
    );

    expect(text).not.toContain("secret-otel");
  });

  it("shows values when a replaced parent table holds no secret keys", () => {
    const text = describeDrift(
      drift("changed", {
        path: ["mcp_servers", "gh"],
        agentValue: false,
        sourceValue: { command: "npx" },
      }),
    );

    expect(text).toContain('New: {"command":"npx"}.');
  });
});

describe("formatSettingPath", () => {
  it("quotes a name that contains a dot", () => {
    expect(
      formatSettingPath(["modelSettings", "claude-opus-5.6", "effort"]),
    ).toBe('modelSettings["claude-opus-5.6"].effort');
  });
});
