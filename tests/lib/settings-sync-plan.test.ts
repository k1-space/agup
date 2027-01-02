import { describe, it, expect } from "bun:test";
import type { JsonObject, JsonValue } from "../../src/lib/json-value";
import type { SettingPath } from "../../src/lib/last-sync";
import { planSettingsSync } from "../../src/lib/settings-sync-plan";

const mustMatchSource: readonly SettingPath[] = [["permissions"], ["sandbox"]];

function planFirstSync(source: JsonObject, agentFile: JsonObject | null) {
  return planSettingsSync({
    sourceSettings: source,
    agentSettings: agentFile,
    lastSync: null,
    mustMatchSource,
  });
}

// The next sync on a machine where agup delivered `lastSource` last time and
// the agent file and the source now hold the given settings.
function planNextSync(settings: {
  lastSource: JsonObject;
  agentFile: JsonObject | null;
  source: JsonObject;
}) {
  return planSettingsSync({
    sourceSettings: settings.source,
    agentSettings: settings.agentFile,
    lastSync: planFirstSync(settings.lastSource, null).lastSync,
    mustMatchSource,
  });
}

describe("planSettingsSync — source settings", () => {
  it("writes a setting that changed in the source", () => {
    const plan = planNextSync({
      lastSource: { model: "opus" },
      agentFile: { model: "opus" },
      source: { model: "sonnet" },
    });

    expect(plan.settingsToWrite).toEqual({ model: "sonnet" });
  });

  it("writes a setting that is new in the source, without drift", () => {
    const plan = planNextSync({
      lastSource: {},
      agentFile: {},
      source: { model: "opus" },
    });

    expect(plan).toMatchObject({
      settingsToWrite: { model: "opus" },
      drift: [],
    });
  });

  it("restores a setting that was changed in the agent file", () => {
    const plan = planNextSync({
      lastSource: { model: "opus" },
      agentFile: { model: "haiku" },
      source: { model: "opus" },
    });

    expect(plan.settingsToWrite).toEqual({ model: "opus" });
  });

  it("reports the old and the new value of a changed setting", () => {
    const plan = planNextSync({
      lastSource: { ui: { theme: "dark" } },
      agentFile: { ui: { theme: "light" } },
      source: { ui: { theme: "dark" } },
    });

    expect(plan.drift).toMatchObject([
      {
        kind: "changed",
        path: ["ui", "theme"],
        agentValue: "light",
        sourceValue: "dark",
      },
    ]);
  });

  it("restores a setting that was removed from the agent file", () => {
    const plan = planNextSync({
      lastSource: { ui: { theme: "dark" } },
      agentFile: { ui: {} },
      source: { ui: { theme: "dark" } },
    });

    expect(plan.settingsToWrite).toEqual({ ui: { theme: "dark" } });
  });

  it("reports a setting that was removed from the agent file", () => {
    const plan = planNextSync({
      lastSource: { ui: { theme: "dark" } },
      agentFile: { ui: {} },
      source: { ui: { theme: "dark" } },
    });

    expect(plan.drift).toMatchObject([
      { kind: "removed", path: ["ui", "theme"], sourceValue: "dark" },
    ]);
  });

  it("reports drift against the newest source when both sides changed", () => {
    const plan = planNextSync({
      lastSource: { model: "opus" },
      agentFile: { model: "haiku" },
      source: { model: "sonnet" },
    });

    expect(plan.drift).toMatchObject([
      { kind: "changed", agentValue: "haiku", sourceValue: "sonnet" },
    ]);
  });

  it("sees no drift when the agent file already has the new source value", () => {
    const plan = planNextSync({
      lastSource: { model: "opus" },
      agentFile: { model: "sonnet" },
      source: { model: "sonnet" },
    });

    expect(plan.drift).toEqual([]);
  });

  it("sees no drift when only the key order inside a list entry differs", () => {
    const plan = planNextSync({
      lastSource: { hooks: { Stop: [{ type: "command", command: "x" }] } },
      agentFile: { hooks: { Stop: [{ command: "x", type: "command" }] } },
      source: { hooks: { Stop: [{ type: "command", command: "x" }] } },
    });

    expect(plan.drift).toEqual([]);
  });

  it("takes over an agent-only setting the source starts to hold, and reports its old value", () => {
    const plan = planNextSync({
      lastSource: {},
      agentFile: { model: "haiku" },
      source: { model: "opus" },
    });

    expect(plan).toMatchObject({
      settingsToWrite: { model: "opus" },
      drift: [{ kind: "changed", agentValue: "haiku" }],
    });
  });

  it("does not confuse settings whose names start the same", () => {
    const plan = planNextSync({
      lastSource: { model: "opus", modelId: 1 },
      agentFile: { model: "opus", modelId: 1 },
      source: { model: "sonnet", modelId: 1 },
    });

    expect(plan.drift).toEqual([]);
  });

  it("tells a name with a dot from a nested setting", () => {
    const plan = planNextSync({
      lastSource: { m: { "a.b": 1 } },
      agentFile: { m: { "a.b": 2, a: { b: 3 } } },
      source: { m: { "a.b": 1 } },
    });

    expect(plan.settingsToWrite).toEqual({ m: { "a.b": 1, a: { b: 3 } } });
  });
});

describe("planSettingsSync — settings dropped from the source", () => {
  it("removes one that is unchanged since the last sync", () => {
    const plan = planNextSync({
      lastSource: { model: "opus", theme: "dark" },
      agentFile: { model: "opus", theme: "dark" },
      source: { model: "opus" },
    });

    expect(plan).toMatchObject({
      settingsToWrite: { model: "opus" },
      drift: [],
    });
  });

  it("keeps one that was changed", () => {
    const plan = planNextSync({
      lastSource: { model: "opus" },
      agentFile: { model: "haiku" },
      source: {},
    });

    expect(plan.settingsToWrite).toEqual({ model: "haiku" });
  });

  it("reports a changed one as drift, not as a new agent-only setting", () => {
    const plan = planNextSync({
      lastSource: { model: "opus" },
      agentFile: { model: "haiku" },
      source: {},
    });

    expect(plan).toMatchObject({
      drift: [{ kind: "droppedAndChanged", path: ["model"] }],
      agentOnlySettingsToReport: [],
    });
  });

  it("removes a changed one that must match the source", () => {
    const plan = planNextSync({
      lastSource: { sandbox: { enabled: true } },
      agentFile: { sandbox: { enabled: false } },
      source: {},
    });

    expect(plan.settingsToWrite).toEqual({});
  });

  it("reports a changed one that must match the source", () => {
    const plan = planNextSync({
      lastSource: { sandbox: { enabled: true } },
      agentFile: { sandbox: { enabled: false } },
      source: {},
    });

    expect(plan.drift).toMatchObject([
      { kind: "droppedAndChanged", path: ["sandbox", "enabled"] },
    ]);
  });
});

describe("planSettingsSync — agent-only settings", () => {
  const withEffort = {
    lastSource: { model: "opus" },
    agentFile: {
      model: "opus",
      modelSettings: { "claude-opus-5.6": { effort: "high" } },
    },
    source: { model: "opus" },
  };

  it("keeps them", () => {
    const plan = planNextSync(withEffort);

    expect(plan.settingsToWrite).toEqual(withEffort.agentFile);
  });

  it("keeps one next to a source setting in the same object", () => {
    const plan = planNextSync({
      lastSource: { ui: { theme: "dark" } },
      agentFile: { ui: { theme: "dark", zoom: 2 } },
      source: { ui: { theme: "light" } },
    });

    expect(plan.settingsToWrite).toEqual({ ui: { theme: "light", zoom: 2 } });
  });

  it("keeps a nested one when the source drops a name with a dot that reads the same", () => {
    const plan = planNextSync({
      lastSource: { "a.b": 1 },
      agentFile: { "a.b": 1, a: { b: 1 } },
      source: {},
    });

    expect(plan.settingsToWrite).toEqual({ a: { b: 1 } });
  });

  it("reports a new one", () => {
    const plan = planNextSync(withEffort);

    expect(plan.agentOnlySettingsToReport).toEqual([
      ["modelSettings", "claude-opus-5.6", "effort"],
    ]);
  });

  it("does not report one again, even when its value changed", () => {
    const earlier = planNextSync(withEffort);

    const plan = planSettingsSync({
      sourceSettings: withEffort.source,
      agentSettings: {
        model: "opus",
        modelSettings: { "claude-opus-5.6": { effort: "low" } },
      },
      lastSync: earlier.lastSync,
      mustMatchSource,
    });

    expect(plan.agentOnlySettingsToReport).toEqual([]);
  });

  it("keeps one in an object the source held empty and then dropped", () => {
    const plan = planNextSync({
      lastSource: { ui: {} },
      agentFile: { ui: { zoom: 2 } },
      source: {},
    });

    expect(plan).toMatchObject({
      settingsToWrite: { ui: { zoom: 2 } },
      drift: [],
    });
  });

  it("reports one that is lost because the source turned its object into a single value", () => {
    const plan = planNextSync({
      lastSource: { ui: { theme: "dark" } },
      agentFile: { ui: { theme: "dark", zoom: 2 } },
      source: { ui: "compact" },
    });

    expect(plan.drift).toMatchObject([
      { kind: "changed", path: ["ui"], agentValue: { theme: "dark", zoom: 2 } },
    ]);
  });

  it("keeps names that exist on every JavaScript object", () => {
    const agentFile = JSON.parse('{"__proto__":{"a":1},"constructor":2}');

    const plan = planNextSync({ lastSource: {}, agentFile, source: {} });

    expect(JSON.stringify(plan.settingsToWrite)).toBe(
      '{"__proto__":{"a":1},"constructor":2}',
    );
  });

  it("keeps agent-only settings without reporting or storing them when reportAgentOnly is false", () => {
    const first = planFirstSync(
      { model: "opus", sandbox: { enabled: true } },
      null,
    );

    const plan = planSettingsSync({
      sourceSettings: { model: "opus", sandbox: { enabled: true } },
      agentSettings: {
        model: "haiku",
        sandbox: { enabled: true, extra: true },
        projects: { "/repo": { trust_level: "trusted" } },
      },
      lastSync: first.lastSync,
      mustMatchSource,
      reportAgentOnly: false,
    });

    expect(plan).toMatchObject({
      settingsToWrite: {
        model: "opus",
        sandbox: { enabled: true },
        projects: { "/repo": { trust_level: "trusted" } },
      },
      agentOnlySettingsToReport: [],
      lastSync: { reportedAgentOnlySettings: [] },
      drift: [
        { kind: "changed", path: ["model"] },
        { kind: "added", path: ["sandbox", "extra"], mustMatchSource: true },
      ],
    });
  });

  it("stays idempotent on a second sync when reportAgentOnly is false", () => {
    const first = planFirstSync({ model: "opus" }, null);
    const synced = planSettingsSync({
      sourceSettings: { model: "opus" },
      agentSettings: {
        model: "opus",
        projects: { "/repo": { trust_level: "trusted" } },
      },
      lastSync: first.lastSync,
      mustMatchSource,
      reportAgentOnly: false,
    });

    const second = planSettingsSync({
      sourceSettings: { model: "opus" },
      agentSettings: synced.settingsToWrite,
      lastSync: synced.lastSync,
      mustMatchSource,
      reportAgentOnly: false,
    });

    expect(second).toMatchObject({
      settingsToWrite: synced.settingsToWrite,
      drift: [],
      agentOnlySettingsToReport: [],
      lastSync: { reportedAgentOnlySettings: [] },
    });
  });
});

describe("planSettingsSync — settings that must match the source", () => {
  const loosened = {
    lastSource: { permissions: { deny: ["A"] } },
    agentFile: {
      permissions: { deny: ["A"], defaultMode: "bypassPermissions" },
      sandbox: { enabled: false },
    },
    source: { permissions: { deny: ["A"] } },
  };

  it("removes settings the source does not have", () => {
    const plan = planNextSync(loosened);

    expect(plan.settingsToWrite).toEqual(loosened.source);
  });

  it("restores one that was removed", () => {
    const plan = planNextSync({
      lastSource: { sandbox: { enabled: true } },
      agentFile: {},
      source: { sandbox: { enabled: true } },
    });

    expect(plan.settingsToWrite).toEqual({ sandbox: { enabled: true } });
  });

  it("reports one that was removed", () => {
    const plan = planNextSync({
      lastSource: { sandbox: { enabled: true } },
      agentFile: {},
      source: { sandbox: { enabled: true } },
    });

    expect(plan.drift).toMatchObject([
      { kind: "removed", path: ["sandbox", "enabled"] },
    ]);
  });

  it("reports each added setting with its value", () => {
    const plan = planNextSync(loosened);

    expect(plan.drift).toMatchObject([
      {
        kind: "added",
        path: ["permissions", "defaultMode"],
        agentValue: "bypassPermissions",
      },
      { kind: "added", path: ["sandbox", "enabled"], agentValue: false },
    ]);
  });

  it("enforces a nested must-match prefix on table values without affecting siblings", () => {
    const nestedMustMatch: readonly SettingPath[] = [
      ["features", "network_proxy"],
    ];
    const first = planSettingsSync({
      sourceSettings: { features: { network_proxy: { enabled: true } } },
      agentSettings: null,
      lastSync: null,
      mustMatchSource: nestedMustMatch,
    });

    const plan = planSettingsSync({
      sourceSettings: { features: { network_proxy: { enabled: true } } },
      agentSettings: {
        features: {
          network_proxy: { enabled: false, extra: "bad" },
          js_repl: true,
        },
      },
      lastSync: first.lastSync,
      mustMatchSource: nestedMustMatch,
    });

    expect(plan).toMatchObject({
      settingsToWrite: {
        features: { network_proxy: { enabled: true }, js_repl: true },
      },
      drift: [
        {
          kind: "changed",
          path: ["features", "network_proxy", "enabled"],
          agentValue: false,
          sourceValue: true,
          mustMatchSource: true,
        },
        {
          kind: "added",
          path: ["features", "network_proxy", "extra"],
          agentValue: "bad",
          mustMatchSource: true,
        },
      ],
    });
  });

  it("stays idempotent on a second sync for a nested must-match prefix", () => {
    const nestedMustMatch: readonly SettingPath[] = [
      ["features", "network_proxy"],
    ];
    const first = planSettingsSync({
      sourceSettings: { features: { network_proxy: { enabled: true } } },
      agentSettings: {
        features: { network_proxy: { enabled: true }, js_repl: true },
      },
      lastSync: null,
      mustMatchSource: nestedMustMatch,
    });

    const second = planSettingsSync({
      sourceSettings: { features: { network_proxy: { enabled: true } } },
      agentSettings: first.settingsToWrite,
      lastSync: first.lastSync,
      mustMatchSource: nestedMustMatch,
    });

    expect(second).toMatchObject({
      settingsToWrite: first.settingsToWrite,
      drift: [],
      agentOnlySettingsToReport: [],
    });
  });

  it("restores a removed boolean setting under a nested must-match prefix", () => {
    const nestedMustMatch: readonly SettingPath[] = [
      ["features", "network_proxy"],
    ];
    const first = planSettingsSync({
      sourceSettings: { features: { network_proxy: true } },
      agentSettings: null,
      lastSync: null,
      mustMatchSource: nestedMustMatch,
    });

    const removed = planSettingsSync({
      sourceSettings: { features: { network_proxy: true } },
      agentSettings: { features: { js_repl: true } },
      lastSync: first.lastSync,
      mustMatchSource: nestedMustMatch,
    });

    expect(removed).toMatchObject({
      settingsToWrite: {
        features: { js_repl: true, network_proxy: true },
      },
      drift: [
        {
          kind: "removed",
          path: ["features", "network_proxy"],
          sourceValue: true,
          mustMatchSource: true,
        },
      ],
    });
  });

  it("removes a dropped-and-changed empty object under a nested must-match prefix", () => {
    const nestedMustMatch: readonly SettingPath[] = [
      ["features", "network_proxy"],
    ];
    const first = planSettingsSync({
      sourceSettings: { features: { network_proxy: true } },
      agentSettings: null,
      lastSync: null,
      mustMatchSource: nestedMustMatch,
    });

    const droppedAndChanged = planSettingsSync({
      sourceSettings: {},
      agentSettings: { features: { network_proxy: {}, js_repl: true } },
      lastSync: first.lastSync,
      mustMatchSource: nestedMustMatch,
    });

    expect(droppedAndChanged).toMatchObject({
      settingsToWrite: { features: { js_repl: true } },
      drift: [
        {
          kind: "droppedAndChanged",
          path: ["features", "network_proxy"],
          agentValue: {},
          mustMatchSource: true,
        },
      ],
    });
  });
});

describe("planSettingsSync — settings whose shape changed", () => {
  it("reports a dropped setting that became an object in the agent file", () => {
    const plan = planNextSync({
      lastSource: { ui: "compact" },
      agentFile: { ui: { zoom: 2 } },
      source: {},
    });

    expect(plan.drift).toMatchObject([
      { kind: "droppedAndChanged", path: ["ui"], agentValue: { zoom: 2 } },
    ]);
  });
});

describe("planSettingsSync — the agent's file as a whole", () => {
  it("writes the source when there is no file yet, without drift", () => {
    const plan = planFirstSync({ model: "opus" }, null);

    expect(plan).toMatchObject({
      settingsToWrite: { model: "opus" },
      drift: [],
    });
  });

  it("reports a removed file once, not every setting in it", () => {
    const plan = planNextSync({
      lastSource: { model: "opus", theme: "dark" },
      agentFile: null,
      source: { model: "opus", theme: "dark" },
    });

    expect(plan.drift).toEqual([{ kind: "fileRemoved" }]);
  });

  it("counts every difference as drift when there is no last sync", () => {
    const plan = planFirstSync(
      { model: "opus", theme: "dark", same: 1 },
      { model: "haiku", same: 1 },
    );

    expect(plan.drift).toMatchObject([
      { kind: "changed", path: ["model"] },
      { kind: "removed", path: ["theme"] },
    ]);
  });

  it("keeps the agent's key order and puts new settings last", () => {
    const plan = planNextSync({
      lastSource: { a: 1, b: { x: 1, y: 1 } },
      agentFile: { b: { y: 1, own: 1, x: 1 }, own: 1, a: 1 },
      source: { a: 2, c: 1, b: { x: 2, y: 1 } },
    });

    expect(JSON.stringify(plan.settingsToWrite)).toBe(
      '{"b":{"y":1,"own":1,"x":2},"own":1,"a":2,"c":1}',
    );
  });
});

// Every combination of last source, agent file and source for one setting,
// over the shapes a value can take.
function everyCombination(toSettings: (value?: JsonValue) => JsonObject) {
  const shapes = [
    undefined,
    1,
    2,
    [1],
    {},
    { x: 1 },
    { x: 2 },
    { x: 1, y: 1 },
    { x: {} },
    { x: { z: 1 } },
  ].map(toSettings);
  return shapes.flatMap((lastSource) =>
    shapes.flatMap((agentFile) =>
      shapes.map((source) => ({ lastSource, agentFile, source })),
    ),
  );
}

const ordinary = (value?: JsonValue) => (value === undefined ? {} : { value });
const mustMatch = (value?: JsonValue) =>
  value === undefined ? {} : { sandbox: value };

describe("planSettingsSync — every combination of shapes", () => {
  it("has nothing to report or change on a second sync", () => {
    const unsettled = [
      ...everyCombination(ordinary),
      ...everyCombination(mustMatch),
    ].filter((settings) => {
      const first = planNextSync(settings);
      const second = planSettingsSync({
        sourceSettings: settings.source,
        agentSettings: first.settingsToWrite,
        lastSync: first.lastSync,
        mustMatchSource,
      });
      return !Bun.deepEquals(second, {
        ...first,
        drift: [],
        agentOnlySettingsToReport: [],
      });
    });

    expect(unsettled).toEqual([]);
  });

  it("sees no drift when only the source changed", () => {
    const drifted = [
      ...everyCombination(ordinary),
      ...everyCombination(mustMatch),
    ].filter(
      ({ lastSource, source }) =>
        planNextSync({ lastSource, agentFile: lastSource, source }).drift
          .length > 0,
    );

    expect(drifted).toEqual([]);
  });

  it("makes settings that must match the source equal to it", () => {
    const different = everyCombination(mustMatch).filter(
      (settings) =>
        !Bun.deepEquals(
          planNextSync(settings).settingsToWrite,
          settings.source,
          true,
        ),
    );

    expect(different).toEqual([]);
  });

  it("keeps an agent-only setting whatever happens to the one next to it", () => {
    for (const { lastSource, agentFile, source } of everyCombination(
      ordinary,
    )) {
      const plan = planNextSync({
        lastSource: { group: lastSource },
        agentFile: { group: { ...agentFile, own: "mine" } },
        source: { group: source },
      });

      expect(plan.settingsToWrite).toMatchObject({ group: { own: "mine" } });
    }
  });
});
