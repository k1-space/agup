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
  sameAsSource: always({ write: "agent", report: "nothing" }),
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
// path prefixes where nothing but the source is allowed. `agentSettings` is
// null when the agent has no file.
export function planSettingsSync(input: {
  sourceSettings: JsonObject;
  agentSettings: JsonObject | null;
  lastSync: LastSync | null;
  mustMatchSource: readonly SettingPath[];
  reportAgentOnly?: boolean;
}): SettingsSyncPlan {
  const {
    sourceSettings,
    agentSettings,
    lastSync,
    mustMatchSource,
    reportAgentOnly = true,
  } = input;
  if (agentSettings === null) return planNewFile(sourceSettings, lastSync);

  const settings = listSettings(sourceSettings, agentSettings, lastSync).map(
    (setting) => decide(setting, lastSync, mustMatchSource),
  );
  const agentOnly = reportAgentOnly
    ? settings.filter(
        ({ sourceValue, decision }) =>
          sourceValue === undefined && decision.write === "agent",
      )
    : [];
  return {
    settingsToWrite: buildSettings(settings),
    drift: settings.flatMap(toDrift),
    agentOnlySettingsToReport: reportAgentOnly
      ? settings
          .filter(({ decision }) => decision.report === "agentOnly")
          .filter(({ path }) => !wasReportedLastSync(lastSync, path))
          .map(({ path }) => path)
      : [],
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
  return [
    ...listEmptyObject(path, sourceValue),
    ...[...keys].flatMap((key) =>
      listSettings(
        valueAt(inSource, key),
        valueAt(inAgentFile, key),
        lastSync,
        [...path, key],
      ),
    ),
  ];
}

// An empty object in the source is a setting of its own: it stays when
// everything the agent put in it goes.
function listEmptyObject(
  path: SettingPath,
  sourceValue: JsonValue | undefined,
): ListedSetting[] {
  return isJsonObject(sourceValue) && !isNonEmptyObject(sourceValue)
    ? [{ path, sourceValue, agentValue: {} }]
    : [];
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
  mustMatchSourcePrefixes: readonly SettingPath[],
): DecidedSetting {
  const mustMatchSource = matchesAnyPrefix(
    setting.path,
    mustMatchSourcePrefixes,
  );
  const rule = RULES[classify(setting, lastSync)];
  return {
    ...setting,
    mustMatchSource,
    decision: mustMatchSource ? rule.mustMatchSource : rule.otherwise,
  };
}

function matchesAnyPrefix(
  path: SettingPath,
  prefixes: readonly SettingPath[],
): boolean {
  return prefixes.some(
    (prefix) =>
      prefix.length > 0 &&
      prefix.length <= path.length &&
      prefix.every((segment, index) => path[index] === segment),
  );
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

function buildSettings(settings: DecidedSetting[]): JsonObject {
  return settings.reduce<JsonObject>((result, setting) => {
    const value = valueToWrite(setting);
    return value === undefined
      ? result
      : withSetting(result, setting.path, value);
  }, {});
}

function valueToWrite(setting: DecidedSetting): JsonValue | undefined {
  switch (setting.decision.write) {
    case "source":
      return setting.sourceValue;
    case "agent":
      return setting.agentValue;
    case "nothing":
      return undefined;
  }
}

function withSetting(
  settings: JsonObject,
  [key, ...rest]: SettingPath,
  value: JsonValue,
): JsonObject {
  if (key === undefined) return settings;
  if (rest.length === 0) return { ...settings, [key]: value };
  const current = valueAt(settings, key);
  const nested = isJsonObject(current) ? current : {};
  return { ...settings, [key]: withSetting(nested, rest, value) };
}
