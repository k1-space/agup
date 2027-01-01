import { createHash } from "crypto";
import {
  canonicalJson,
  isJsonObject,
  isNonEmptyObject,
  type JsonValue,
} from "./json-value";

// Where a setting sits in the settings file, one key per level. Keys may
// contain dots, so a path is never joined into one string.
export type SettingPath = readonly string[];

// What agup wrote the last time it ran. Settings are remembered as hashes
// only, because their values can be secret.
export type LastSync = {
  settingHashes: { [pathKey: string]: string };
  // Agent-only settings the user has been told about.
  reportedAgentOnlySettings: string[];
};

export function pathKey(path: SettingPath): string {
  return JSON.stringify(path);
}

function hashValue(value: JsonValue): string {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

const EMPTY_OBJECT_HASH = hashValue({});

// One hash per setting in `value`, keyed by the setting's full path.
export function hashSettings(
  value: JsonValue,
  path: SettingPath = [],
): LastSync["settingHashes"] {
  if (!isNonEmptyObject(value)) return { [pathKey(path)]: hashValue(value) };
  return Object.assign(
    {},
    ...Object.entries(value).map(([key, item]) =>
      hashSettings(item, [...path, key]),
    ),
  );
}

// The settings agup wrote at `path` or anywhere below it.
function hashesWithin(lastSync: LastSync, path: SettingPath): string[] {
  const exact = pathKey(path);
  const below = `${exact.slice(0, -1)},`;
  return Object.keys(lastSync.settingHashes).filter(
    (key) => key === exact || key.startsWith(below),
  );
}

export function wasWrittenLastSync(
  lastSync: LastSync | null,
  path: SettingPath,
): boolean {
  return lastSync !== null && hashesWithin(lastSync, path).length > 0;
}

// Without a last sync there is nothing to compare with, so nothing counts as
// unchanged.
export function isUnchangedSinceLastSync(
  lastSync: LastSync | null,
  path: SettingPath,
  agentValue: JsonValue | undefined,
): boolean {
  if (lastSync === null) return false;
  const current =
    agentValue === undefined ? {} : hashSettings(agentValue, path);
  return (
    hashesWithin(lastSync, path).length === Object.keys(current).length &&
    Object.entries(current).every(
      ([key, hash]) => lastSync.settingHashes[key] === hash,
    )
  );
}

// Whether agup wrote a single value at `path` that the agent file no longer
// has as such. An empty object the agent has since put settings in does not
// count: those are the agent's own.
export function wasSingleSettingLastSync(
  lastSync: LastSync | null,
  path: SettingPath,
  agentValue: JsonValue | undefined,
): boolean {
  const hash = lastSync?.settingHashes[pathKey(path)];
  if (hash === undefined) return false;
  return hash !== EMPTY_OBJECT_HASH || !isNonEmptyObject(agentValue);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

// Null when nothing usable was stored, which counts as no last sync.
export function parseLastSync(stored: unknown): LastSync | null {
  if (!isJsonObject(stored)) return null;
  const { settingHashes, reportedAgentOnlySettings } = stored;
  if (!isJsonObject(settingHashes)) return null;
  if (!Array.isArray(reportedAgentOnlySettings)) return null;
  const hashes = Object.entries(settingHashes).flatMap(
    ([key, hash]): [string, string][] => (isString(hash) ? [[key, hash]] : []),
  );
  return {
    settingHashes: Object.fromEntries(hashes),
    reportedAgentOnlySettings: reportedAgentOnlySettings.filter(isString),
  };
}
