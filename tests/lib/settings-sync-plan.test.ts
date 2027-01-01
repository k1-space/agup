import { describe, it, expect } from "bun:test";
import type { JsonObject, JsonValue } from "../../src/lib/json-value";
import { describeDrift, formatSettingPath } from "../../src/lib/drift-text";
import type { LastSync } from "../../src/lib/last-sync";
import { planSettingsSync } from "../../src/lib/settings-sync-plan";

const mustMatchSource = ["permissions", "sandbox"];

function plan(
  source: JsonObject,
  live: JsonObject | null,
  lastSync: LastSync | null,
) {
  const result = planSettingsSync({
    sourceSettings: source,
    agentSettings: live,
    lastSync,
    mustMatchSource,
  });
  return {
    settings: result.settingsToWrite,
    record: result.lastSync,
    findings: result.drift,
    newlyKept: result.agentOnlySettingsToReport.map(formatSettingPath),
  };
}

// The record agup holds after delivering `source` to a machine without a file.
function recordOf(source: JsonObject): LastSync {
  return plan(source, null, null).record;
}

// One sync: `before` is what the source held last time, null for no record.
function reconcile(
  before: JsonObject | null,
  live: JsonObject | null,
  source: JsonObject,
) {
  const result = plan(source, live, before === null ? null : recordOf(before));
  return { ...result, warnings: result.findings.map(describeDrift) };
}

// The outcome a user sees, without the record.
function outcome(
  before: JsonObject | null,
  live: JsonObject | null,
  source: JsonObject,
) {
  const { settings, warnings, newlyKept } = reconcile(before, live, source);
  return { settings, warnings, newlyKept };
}

describe("planSettingsSync", () => {
  it("writes changed, new and dropped source settings without a warning when the live file is as agup left it", () => {
    expect(
      outcome(
        { model: "opus", old: 1, permissions: { deny: ["A"], ask: ["B"] } },
        { model: "opus", old: 1, permissions: { deny: ["A"], ask: ["B"] } },
        { model: "sonnet", added: true, permissions: { deny: ["A", "C"] } },
      ),
    ).toEqual({
      settings: {
        model: "sonnet",
        added: true,
        permissions: { deny: ["A", "C"] },
      },
      warnings: [],
      newlyKept: [],
    });
  });

  it("does not confuse keys that start the same", () => {
    expect(
      outcome(
        { model: "opus", modelId: 1 },
        { model: "opus", modelId: 1 },
        { model: "sonnet", modelId: 1 },
      ).warnings,
    ).toEqual([]);
  });

  it("keeps a setting the source does not have and names it, dots in keys included", () => {
    expect(
      outcome(
        { model: "opus" },
        {
          model: "opus",
          modelSettings: { "claude-opus-5.6": { effort: "high" } },
        },
        { model: "opus" },
      ),
    ).toEqual({
      settings: {
        model: "opus",
        modelSettings: { "claude-opus-5.6": { effort: "high" } },
      },
      warnings: [],
      newlyKept: ['modelSettings["claude-opus-5.6"].effort'],
    });
  });

  it("keeps a setting the source does not have next to a managed one in the same object", () => {
    expect(
      outcome({ ui: { a: 1 } }, { ui: { b: 2, a: 1 } }, { ui: { a: 1 } }),
    ).toEqual({
      settings: { ui: { b: 2, a: 1 } },
      warnings: [],
      newlyKept: ["ui.b"],
    });
  });

  it("tells a managed dotted key from a nested one", () => {
    expect(
      outcome(
        { m: { "a.b": 1 } },
        { m: { "a.b": 2, a: { b: 3 } } },
        { m: { "a.b": 1 } },
      ),
    ).toEqual({
      settings: { m: { "a.b": 1, a: { b: 3 } } },
      warnings: [
        'm["a.b"] was changed outside agup; source value restored. Old: 2. New: 1.',
      ],
      newlyKept: ["m.a.b"],
    });
  });

  it("mentions an unmanaged setting once, even when its value changes later", () => {
    const source = { model: "opus" };
    const first = plan(
      source,
      { model: "opus", effort: "low" },
      recordOf(source),
    );

    const second = plan(
      source,
      { model: "opus", effort: "high" },
      first.record,
    );

    expect([first.newlyKept, second.newlyKept, second.settings]).toEqual([
      ["effort"],
      [],
      { model: "opus", effort: "high" },
    ]);
  });

  it("restores a managed setting that was changed or removed", () => {
    expect(
      outcome(
        { model: "opus", ui: { theme: "dark" } },
        { model: "haiku", ui: {} },
        { model: "opus", ui: { theme: "dark" } },
      ),
    ).toEqual({
      settings: { model: "opus", ui: { theme: "dark" } },
      warnings: [
        'model was changed outside agup; source value restored. Old: "haiku". New: "opus".',
        'ui.theme was removed outside agup; source value restored. Old: not set. New: "dark".',
      ],
      newlyKept: [],
    });
  });

  it("warns with the newest source value when source and live both changed a setting", () => {
    expect(
      outcome({ model: "opus" }, { model: "haiku" }, { model: "sonnet" })
        .warnings,
    ).toEqual([
      'model was changed outside agup; source value restored. Old: "haiku". New: "sonnet".',
    ]);
  });

  it("does not warn when the live file already has the value the source changed to", () => {
    expect(
      outcome({ model: "opus" }, { model: "sonnet" }, { model: "sonnet" })
        .warnings,
    ).toEqual([]);
  });

  it("warns when the source starts managing a setting that had another value", () => {
    expect(outcome({}, { model: "haiku" }, { model: "opus" }).warnings).toEqual(
      [
        'model was changed outside agup; source value restored. Old: "haiku". New: "opus".',
      ],
    );
  });

  it("names the entries added to and removed from a limits list", () => {
    expect(
      outcome(
        { permissions: { allow: ["Read", "Edit"] } },
        { permissions: { allow: ["Read", "Bash(rm:*)", "Read"] } },
        { permissions: { allow: ["Read", "Edit"] } },
      ),
    ).toEqual({
      settings: { permissions: { allow: ["Read", "Edit"] } },
      warnings: [
        'permissions.allow was changed outside agup; source value restored. Outside change: added "Bash(rm:*)", "Read"; removed "Edit".',
      ],
      newlyKept: [],
    });
  });

  it("reports a reordered limits list as such", () => {
    expect(
      outcome(
        { permissions: { deny: ["A", "B"] } },
        { permissions: { deny: ["B", "A"] } },
        { permissions: { deny: ["A", "B"] } },
      ).warnings,
    ).toEqual([
      "permissions.deny was changed outside agup; source value restored. Outside change: entries reordered.",
    ]);
  });

  it("removes anything added to the limits, also when the source has no such key", () => {
    expect(
      outcome(
        { permissions: { deny: ["A"] } },
        {
          permissions: { deny: ["A"], defaultMode: "bypassPermissions" },
          sandbox: { enabled: false },
        },
        { permissions: { deny: ["A"] } },
      ),
    ).toEqual({
      settings: { permissions: { deny: ["A"] } },
      warnings: [
        'permissions.defaultMode was added outside agup; removed. Old: "bypassPermissions".',
        "sandbox.enabled was added outside agup; removed. Old: false.",
      ],
      newlyKept: [],
    });
  });

  it("restores a limit that was removed", () => {
    expect(
      outcome(
        { sandbox: { enabled: true } },
        {},
        { sandbox: { enabled: true } },
      ),
    ).toEqual({
      settings: { sandbox: { enabled: true } },
      warnings: [
        "sandbox.enabled was removed outside agup; source value restored. Old: not set. New: true.",
      ],
      newlyKept: [],
    });
  });

  it("keeps a dropped setting that was changed outside, and removes it in the limits", () => {
    expect(
      outcome(
        { model: "opus", sandbox: { enabled: true } },
        { model: "haiku", sandbox: { enabled: false } },
        {},
      ),
    ).toEqual({
      settings: { model: "haiku" },
      warnings: [
        'model is no longer in the source but was changed outside agup; kept. Value: "haiku".',
        "sandbox.enabled is no longer in the source but was changed outside agup; removed. Old: false.",
      ],
      newlyKept: [],
    });
  });

  it("keeps the user's own setting in an object the source held empty and then dropped", () => {
    expect(outcome({ a: {} }, { a: { x: 1 } }, {})).toEqual({
      settings: { a: { x: 1 } },
      warnings: [],
      newlyKept: ["a.x"],
    });
  });

  it("without a record, counts every managed setting that differs as changed outside", () => {
    expect(
      outcome(
        null,
        { model: "haiku", effort: "high", same: 1 },
        { model: "opus", same: 1, missing: 2 },
      ),
    ).toEqual({
      settings: { model: "opus", effort: "high", same: 1, missing: 2 },
      warnings: [
        'model was changed outside agup; source value restored. Old: "haiku". New: "opus".',
        "missing was removed outside agup; source value restored. Old: not set. New: 2.",
      ],
      newlyKept: ["effort"],
    });
  });

  it("writes the source without a warning when there was never a file", () => {
    expect(outcome(null, null, { model: "opus" })).toEqual({
      settings: { model: "opus" },
      warnings: [],
      newlyKept: [],
    });
  });

  it("warns once when the whole file was removed", () => {
    expect(
      outcome({ model: "opus", a: 1 }, null, { model: "opus", a: 1 }).warnings,
    ).toEqual(["the file was removed outside agup; written again."]);
  });

  it("names a changed environment variable without either value", () => {
    const { warnings } = reconcile(
      { env: { A: "secret-1", B: "secret-2", C: "secret-3" } },
      { env: { A: "secret-4", C: "secret-5" } },
      { env: { A: "secret-1", B: "secret-2" } },
    );

    expect(warnings).toEqual([
      "env.A was changed outside agup; source value restored.",
      "env.C is no longer in the source but was changed outside agup; kept.",
      "env.B was removed outside agup; source value restored.",
    ]);
  });

  it("hides the values when env itself is replaced by something else", () => {
    expect(
      outcome({ env: { A: "secret" } }, { env: "secret" }, { env: { A: "x" } })
        .warnings,
    ).toEqual(["env was changed outside agup; source value restored."]);
  });

  it("records hashes, never values", () => {
    const { record } = reconcile(
      null,
      { mine: "user-secret" },
      { env: { TOKEN: "source-secret" } },
    );

    expect(JSON.stringify(record)).not.toContain("secret");
  });

  it("keeps the live key order and appends new settings", () => {
    const { settings } = reconcile(
      { a: 1, b: { x: 1, y: 1 } },
      { b: { y: 1, mine: 1, x: 1 }, mine: 1, a: 1 },
      { a: 2, c: 1, b: { x: 2, y: 1 } },
    );

    expect(JSON.stringify(settings)).toBe(
      '{"b":{"y":1,"mine":1,"x":2},"mine":1,"a":2,"c":1}',
    );
  });

  it("does not count object key order as a change", () => {
    const hooks = { Stop: [{ type: "command", command: "x" }] };
    const reordered = { Stop: [{ command: "x", type: "command" }] };

    expect(
      outcome({ hooks }, { hooks: reordered }, { hooks }).warnings,
    ).toEqual([]);
  });

  it("handles keys that exist on every JavaScript object", () => {
    const live = JSON.parse('{"__proto__":{"a":1},"constructor":2}');

    const { settings, warnings } = reconcile({}, live, { toString: "x" });

    expect([JSON.stringify(settings), warnings]).toEqual([
      '{"__proto__":{"a":1},"constructor":2,"toString":"x"}',
      [],
    ]);
  });
});

// Every combination of last source, live file and new source for one key, over
// the shapes that interact: absent, scalar, list, empty and nested objects.
const SHAPES: (JsonValue | undefined)[] = [
  undefined,
  1,
  2,
  [1],
  {},
  { x: 1 },
  { x: 2 },
  { y: 1 },
  { x: 1, y: 1 },
  { x: {} },
  { x: { z: 1 } },
];

function at(key: string, value: JsonValue | undefined): JsonObject {
  return value === undefined ? {} : { [key]: value };
}

function combinations(key: string) {
  return SHAPES.flatMap((before) =>
    SHAPES.flatMap((live) =>
      SHAPES.map((source) => ({
        before: at(key, before),
        live: at(key, live),
        source: at(key, source),
      })),
    ),
  );
}

function leafValues(value: JsonValue): Map<string, string> {
  return new Map(
    leaves(value).map((leaf) => {
      const at = leaf.indexOf("=");
      return [leaf.slice(0, at), leaf.slice(at + 1)];
    }),
  );
}

function leaves(value: JsonValue, path = ""): string[] {
  return typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length > 0
    ? Object.entries(value).flatMap(([k, v]) => leaves(v, `${path}/${k}`))
    : [`${path}=${JSON.stringify(value)}`];
}

describe("planSettingsSync — every combination of shapes", () => {
  it("has nothing left to report or change on a second sync", () => {
    const unsettled = [...combinations("a"), ...combinations("sandbox")].filter(
      ({ before, live, source }) => {
        const first = reconcile(before, live, source);
        const second = plan(source, first.settings, first.record);
        return (
          second.findings.length > 0 ||
          second.newlyKept.length > 0 ||
          JSON.stringify([second.settings, second.record.settingHashes]) !==
            JSON.stringify([first.settings, first.record.settingHashes])
        );
      },
    );

    expect(unsettled).toEqual([]);
  });

  it("leaves the limits exactly as the source has them", () => {
    const wrong = combinations("sandbox").filter(
      ({ before, live, source }) =>
        !Bun.deepEquals(reconcile(before, live, source).settings, source, true),
    );

    expect(wrong).toEqual([]);
  });

  it("stays silent when only the source changed", () => {
    const noisy = [...combinations("a"), ...combinations("sandbox")].filter(
      ({ before, source }) => {
        const { findings, newlyKept } = reconcile(before, before, source);
        return findings.length > 0 || newlyKept.length > 0;
      },
    );

    expect(noisy).toEqual([]);
  });

  it("reports every outside change to the limits the source did not make too", () => {
    const silent = combinations("sandbox").filter(
      ({ before, live, source }) => {
        const was = leafValues(before);
        const is = leafValues(live);
        const next = leafValues(source);
        const changedOutside = [...new Set([...was.keys(), ...is.keys()])]
          // An empty object says nothing its missing children do not.
          .filter((path) => is.get(path) !== "{}" && was.get(path) !== "{}")
          .some(
            (path) =>
              is.get(path) !== was.get(path) && is.get(path) !== next.get(path),
          );
        return (
          changedOutside &&
          reconcile(before, live, source).findings.length === 0
        );
      },
    );

    expect(silent).toEqual([]);
  });

  it("never loses a setting agup did not write without reporting it", () => {
    const lost = combinations("a").filter(({ before, live, source }) => {
      const { settings, findings } = reconcile(before, live, source);
      const after = leaves(settings);
      const ours = leaves(before);
      return (
        findings.length === 0 &&
        leaves(live).some(
          (leaf) =>
            !leaf.endsWith("={}") &&
            !after.includes(leaf) &&
            !ours.includes(leaf),
        )
      );
    });

    expect(lost).toEqual([]);
  });
});
