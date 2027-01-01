import {
  isJsonObject,
  isNonEmptyObject,
  isSameValue,
  valueAt,
  type JsonObject,
  type JsonValue,
} from "./json-value";
import {
  hashSettings,
  isUnchangedSinceLastSync,
  pathKey,
  wasSingleSettingLastSync,
  wasWrittenLastSync,
  type LastSync,
  type SettingPath,
} from "./last-sync";

export type SettingDrift = {
  kind: "changed" | "removed" | "added" | "droppedAndChanged";
  path: SettingPath;
  sourceValue: JsonValue | undefined;
  agentValue: JsonValue | undefined;
  mustMatchSource: boolean;
};

export type Drift = { kind: "fileRemoved" } | SettingDrift;

export type SettingsSyncPlan = {
  settingsToWrite: JsonObject;
  drift: Drift[];
  agentOnlySettingsToReport: SettingPath[];
  lastSync: LastSync;
};

type SettingState =
  | "sameAsSource"
  | "changedInSource"
  | "changed"
  | "removed"
  | "droppedFromSource"
  | "droppedAndChanged"
  | "agentOnly";

type Decision = {
  write: "source" | "agent" | "nothing";
  report: SettingDrift["kind"] | "agentOnly" | "nothing";
};

type Rule = { mustMatchSource: Decision; otherwise: Decision };

function always(decision: Decision): Rule {
  return { mustMatchSource: decision, otherwise: decision };
}

// What to do with a setting, by what happened to it since the last sync. The
// README has the same table in words.
const RULES: Record<SettingState, Rule> = {
  sameAsSource: always({ write: "source", report: "nothing" }),
  changedInSource: always({ write: "source", report: "nothing" }),
  changed: always({ write: "source", report: "changed" }),
  removed: always({ write: "source", report: "removed" }),
  droppedFromSource: always({ write: "nothing", report: "nothing" }),
  droppedAndChanged: {
    mustMatchSource: { write: "nothing", report: "droppedAndChanged" },
    otherwise: { write: "agent", report: "droppedAndChanged" },
  },
  agentOnly: {
    mustMatchSource: { write: "nothing", report: "added" },
    otherwise: { write: "agent", report: "agentOnly" },
  },
};

type ListedSetting = {
  path: SettingPath;
  sourceValue: JsonValue | undefined;
  agentValue: JsonValue | undefined;
};

type DecidedSetting = ListedSetting & {
  mustMatchSource: boolean;
  decision: Decision;
};

// Decides what the agent's settings file should hold: every source setting,
// plus the agent-only settings that are kept. `mustMatchSource` names the
// top-level keys where nothing but the source is allowed. `agentSettings` is
// null when the agent has no file.
export function planSettingsSync(input: {
  sourceSettings: JsonObject;
  agentSettings: JsonObject | null;
  lastSync: LastSync | null;
  mustMatchSource: readonly string[];
}): SettingsSyncPlan {
  const { sourceSettings, agentSettings, lastSync, mustMatchSource } = input;
  if (agentSettings === null) return planNewFile(sourceSettings, lastSync);

  const settings = listSettings(sourceSettings, agentSettings, lastSync).map(
    (setting) => decide(setting, lastSync, mustMatchSource),
  );
  const agentOnly = settings.filter(
    ({ decision }) => decision.write === "agent",
  );
  return {
    settingsToWrite: buildSettings(sourceSettings, agentOnly, agentSettings),
    drift: settings.flatMap(toDrift),
    agentOnlySettingsToReport: settings
      .filter(({ decision }) => decision.report === "agentOnly")
      .filter(({ path }) => !wasReportedLastSync(lastSync, path))
      .map(({ path }) => path),
    lastSync: toLastSync(sourceSettings, agentOnly),
  };
}

function planNewFile(
  sourceSettings: JsonObject,
  lastSync: LastSync | null,
): SettingsSyncPlan {
  return {
    settingsToWrite: sourceSettings,
    drift: lastSync === null ? [] : [{ kind: "fileRemoved" }],
    agentOnlySettingsToReport: [],
    lastSync: toLastSync(sourceSettings, []),
  };
}

// Every setting in the source or the agent file, in the agent file's order.
// Objects are followed down to their settings on both sides at once, so an
// object that became a single value, or the reverse, is one setting.
function listSettings(
  sourceValue: JsonValue | undefined,
  agentValue: JsonValue | undefined,
  lastSync: LastSync | null,
  path: SettingPath = [],
): ListedSetting[] {
  if (isOneSetting({ path, sourceValue, agentValue }, lastSync))
    return [{ path, sourceValue, agentValue }];

  const inSource = isJsonObject(sourceValue) ? sourceValue : {};
  const inAgentFile = isJsonObject(agentValue) ? agentValue : {};
  const keys = new Set([...Object.keys(inAgentFile), ...Object.keys(inSource)]);
  return [...keys].flatMap((key) =>
    listSettings(valueAt(inSource, key), valueAt(inAgentFile, key), lastSync, [
      ...path,
      key,
    ]),
  );
}

function isOneSetting(
  { path, sourceValue, agentValue }: ListedSetting,
  lastSync: LastSync | null,
): boolean {
  if (sourceValue !== undefined && agentValue !== undefined)
    return !isJsonObject(sourceValue) || !isJsonObject(agentValue);
  const onlyValue = sourceValue === undefined ? agentValue : sourceValue;
  return (
    !isNonEmptyObject(onlyValue) ||
    wasSingleSettingLastSync(lastSync, path, agentValue)
  );
}

function classify(
  { path, sourceValue, agentValue }: ListedSetting,
  lastSync: LastSync | null,
): SettingState {
  const isUnchanged = isUnchangedSinceLastSync(lastSync, path, agentValue);
  if (sourceValue === undefined) {
    if (isUnchanged) return "droppedFromSource";
    return wasWrittenLastSync(lastSync, path)
      ? "droppedAndChanged"
      : "agentOnly";
  }
  if (agentValue !== undefined && isSameValue(sourceValue, agentValue))
    return "sameAsSource";
  if (isUnchanged) return "changedInSource";
  return agentValue === undefined ? "removed" : "changed";
}

function decide(
  setting: ListedSetting,
  lastSync: LastSync | null,
  mustMatchSourceKeys: readonly string[],
): DecidedSetting {
  const [topLevelKey = ""] = setting.path;
  const mustMatchSource = mustMatchSourceKeys.includes(topLevelKey);
  const rule = RULES[classify(setting, lastSync)];
  return {
    ...setting,
    mustMatchSource,
    decision: mustMatchSource ? rule.mustMatchSource : rule.otherwise,
  };
}

function toDrift(setting: DecidedSetting): SettingDrift[] {
  const { decision, path, sourceValue, agentValue, mustMatchSource } = setting;
  if (decision.report === "nothing" || decision.report === "agentOnly")
    return [];
  return [
    { kind: decision.report, path, sourceValue, agentValue, mustMatchSource },
  ];
}

function wasReportedLastSync(
  lastSync: LastSync | null,
  path: SettingPath,
): boolean {
  return lastSync?.reportedAgentOnlySettings.includes(pathKey(path)) ?? false;
}

function toLastSync(
  sourceSettings: JsonObject,
  agentOnly: DecidedSetting[],
): LastSync {
  return {
    settingHashes: isNonEmptyObject(sourceSettings)
      ? hashSettings(sourceSettings)
      : {},
    reportedAgentOnlySettings: agentOnly.flatMap(({ path, agentValue }) =>
      agentValue === undefined
        ? []
        : Object.keys(hashSettings(agentValue, path)),
    ),
  };
}

function buildSettings(
  sourceSettings: JsonObject,
  agentOnly: DecidedSetting[],
  agentSettings: JsonObject,
): JsonObject {
  const settings = agentOnly.reduce(
    (result, { path, agentValue }) =>
      agentValue === undefined ? result : withSetting(result, path, agentValue),
    sourceSettings,
  );
  return inAgentFileOrder(settings, agentSettings);
}

function withSetting(
  settings: JsonObject,
  [key, ...rest]: SettingPath,
  value: JsonValue,
): JsonObject {
  if (key === undefined) return settings;
  const current = valueAt(settings, key);
  const updated =
    rest.length === 0
      ? value
      : withSetting(isJsonObject(current) ? current : {}, rest, value);
  return Object.fromEntries([
    ...Object.entries(settings).filter(([name]) => name !== key),
    [key, updated],
  ]);
}

// The agent's own key order is kept, so a sync never rewrites a file only to
// reorder it. Keys the agent file lacks follow in source order.
function inAgentFileOrder(
  settings: JsonObject,
  agentSettings: JsonObject,
): JsonObject {
  const keys = new Set([
    ...Object.keys(agentSettings).filter((key) => Object.hasOwn(settings, key)),
    ...Object.keys(settings),
  ]);
  return Object.fromEntries(
    [...keys].flatMap((key) => {
      const value = valueAt(settings, key);
      const agentValue = valueAt(agentSettings, key);
      if (value === undefined) return [];
      if (isJsonObject(value) && isJsonObject(agentValue))
        return [[key, inAgentFileOrder(value, agentValue)]];
      const isSame = agentValue !== undefined && isSameValue(value, agentValue);
      return [[key, isSame ? agentValue : value]];
    }),
  );
}
