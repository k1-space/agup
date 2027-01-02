import { canonicalJson, isJsonObject, type JsonValue } from "./json-value";
import type { SettingPath } from "./last-sync";
import type { Drift, SettingDrift } from "./settings-sync-plan";

export function describeDrift(drift: Drift): string {
  switch (drift.kind) {
    case "fileRemoved":
      return describeRemovedFile();
    case "changed":
      return describeChangedSetting(drift);
    case "removed":
      return describeRemovedSetting(drift);
    case "added":
      return describeAddedSetting(drift);
    case "droppedAndChanged":
      return describeDroppedSetting(drift);
  }
}

export function formatSettingPath(path: SettingPath): string {
  return path
    .map((key, index) => {
      if (!/^[A-Za-z_$][\w$-]*$/.test(key)) return `[${JSON.stringify(key)}]`;
      return index === 0 ? key : `.${key}`;
    })
    .join("");
}

function describeRemovedFile(): string {
  return "the file was removed since the last sync; written again.";
}

function describeChangedSetting(drift: SettingDrift): string {
  const { path, sourceValue, agentValue, mustMatchSource } = drift;
  const restored = `${formatSettingPath(path)} changed since the last sync; source value restored.`;
  // In a list that must match the source, the entries that got in or out
  // matter more than the two full lists.
  if (
    mustMatchSource &&
    !mayHoldCredentials(drift) &&
    Array.isArray(sourceValue) &&
    Array.isArray(agentValue)
  )
    return `${restored} Entries: ${describeListChange(sourceValue, agentValue)}.`;
  return `${restored}${describeValue("Old", drift, agentValue)}${describeValue("New", drift, sourceValue)}`;
}

function describeRemovedSetting(drift: SettingDrift): string {
  const { path, sourceValue, agentValue } = drift;
  return `${formatSettingPath(path)} was removed since the last sync; source value restored.${describeValue("Old", drift, agentValue)}${describeValue("New", drift, sourceValue)}`;
}

function describeAddedSetting(drift: SettingDrift): string {
  return `${formatSettingPath(drift.path)} was added since the last sync; removed.${describeValue("Old", drift, drift.agentValue)}`;
}

function describeDroppedSetting(drift: SettingDrift): string {
  const { path, agentValue, mustMatchSource } = drift;
  const dropped = `${formatSettingPath(path)} is no longer in the source but changed since the last sync`;
  return mustMatchSource
    ? `${dropped}; removed.${describeValue("Old", drift, agentValue)}`
    : `${dropped}; kept.${describeValue("Value", drift, agentValue)}`;
}

const SECRET_SEGMENTS = new Set([
  "env",
  "http_headers",
  "experimental_bearer_token",
]);

function isSecretPath(path: SettingPath): boolean {
  const [first, second, , fourth] = path;
  if (first === "sandboxProxy") return true;
  if (path.some((segment) => SECRET_SEGMENTS.has(segment))) return true;
  if (
    first === "shell_environment_policy" &&
    (path.length === 1 || second === "set")
  ) {
    return true;
  }
  return first === "otel" && second === "exporter" && fourth === "headers";
}

function valueContainsSecret(
  path: SettingPath,
  value: JsonValue | undefined,
): boolean {
  if (value === undefined) return false;
  if (Array.isArray(value)) {
    return value.some((item) => valueContainsSecret(path, item));
  }
  if (!isJsonObject(value)) return false;
  return Object.entries(value).some(([key, nested]) => {
    const nestedPath = [...path, key];
    return isSecretPath(nestedPath) || valueContainsSecret(nestedPath, nested);
  });
}

// Environment variables, proxy settings, and auth headers often hold
// credentials, and this text ends up in terminals and logs, so only their
// names are shown — including when a parent table holding them is replaced.
function mayHoldCredentials(drift: SettingDrift): boolean {
  return (
    isSecretPath(drift.path) ||
    valueContainsSecret(drift.path, drift.agentValue) ||
    valueContainsSecret(drift.path, drift.sourceValue)
  );
}

function describeValue(
  label: string,
  drift: SettingDrift,
  value: JsonValue | undefined,
): string {
  if (mayHoldCredentials(drift)) return "";
  return ` ${label}: ${value === undefined ? "not set" : JSON.stringify(value)}.`;
}

function describeListChange(
  sourceList: JsonValue[],
  agentList: JsonValue[],
): string {
  const added = entriesMissingFrom(sourceList, agentList);
  const removed = entriesMissingFrom(agentList, sourceList);
  const parts = [
    ...(added.length > 0 ? [`added ${added.join(", ")}`] : []),
    ...(removed.length > 0 ? [`removed ${removed.join(", ")}`] : []),
  ];
  return parts.length > 0 ? parts.join("; ") : "reordered";
}

// Entries of `list` that `other` lacks. An entry listed twice counts twice.
function entriesMissingFrom(other: JsonValue[], list: JsonValue[]): string[] {
  const unmatched = other.map(canonicalJson);
  return list
    .filter((entry) => {
      const at = unmatched.indexOf(canonicalJson(entry));
      if (at === -1) return true;
      unmatched.splice(at, 1);
      return false;
    })
    .map((entry) => JSON.stringify(entry));
}
