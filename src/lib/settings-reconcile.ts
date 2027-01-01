import { createHash } from "crypto";
import type { JsonObject, JsonValue } from "./fs";

// A setting is a leaf: the deepest path that is not a non-empty object. Lists
// are one setting, so a user's own key next to a managed one is told apart
// from it, while a list is always delivered whole.
type SettingPath = readonly string[];

// Record keys are paths as JSON arrays, because settings keys may contain any
// separator (e.g. modelSettings["claude-opus-5.6"]).
export type SettingsRecord = {
  // Fingerprint of every setting agup wrote. Hashes only: values can be secret.
  written: { [pathKey: string]: string };
  // Settings agup does not manage and has already mentioned.
  mentioned: string[];
};

export type SettingsFinding =
  | { kind: "file-removed" }
  | {
      kind: "changed";
      path: SettingPath;
      live: JsonValue;
      source: JsonValue;
      isLimit: boolean;
    }
  | { kind: "removed"; path: SettingPath; source: JsonValue }
  | { kind: "added-limit"; path: SettingPath; live: JsonValue }
  // Dropped from the source, but no longer what agup wrote.
  | { kind: "dropped"; path: SettingPath; live: JsonValue; isLimit: boolean };

export type ReconciledSettings = {
  settings: JsonObject;
  record: SettingsRecord;
  findings: SettingsFinding[];
  // Unmanaged settings seen for the first time.
  newlyKept: string[];
};

function isObject(value: JsonValue | undefined): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isContainer(value: JsonValue | undefined): value is JsonObject {
  return isObject(value) && Object.keys(value).length > 0;
}

function child(value: JsonObject, key: string): JsonValue | undefined {
  return Object.hasOwn(value, key) ? value[key] : undefined;
}

// Object key order carries no meaning, so it never counts as a change.
function canonical(value: JsonValue): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (isObject(value))
    return `{${Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
      .join(",")}}`;
  return JSON.stringify(value);
}

function fingerprint(value: JsonValue): string {
  return createHash("sha256").update(canonical(value)).digest("hex");
}

function fingerprints(
  path: SettingPath,
  value: JsonValue,
): [pathKey: string, hash: string][] {
  return isContainer(value)
    ? Object.entries(value).flatMap(([key, item]) =>
        fingerprints([...path, key], item),
      )
    : [[JSON.stringify(path), fingerprint(value)]];
}

const EMPTY_OBJECT = fingerprint({});

export function parseSettingsRecord(value: unknown): SettingsRecord | null {
  if (typeof value !== "object" || value === null) return null;
  if (!("written" in value) || !("mentioned" in value)) return null;
  const { written, mentioned } = value;
  if (typeof written !== "object" || written === null) return null;
  const hashes: [string, string][] = [];
  for (const [key, hash] of Object.entries(written)) {
    if (typeof hash !== "string") return null;
    hashes.push([key, hash]);
  }
  if (!Array.isArray(mentioned)) return null;
  const paths = mentioned.filter((item) => typeof item === "string");
  return { written: Object.fromEntries(hashes), mentioned: paths };
}

// Decides what a settings file shared with the tool should hold: the source's
// settings, plus the tool's own ones outside `limitKeys`. `live` is null when
// there is no file, `record` when agup has not recorded a sync of it.
export function reconcileSettings(input: {
  source: JsonObject;
  live: JsonObject | null;
  record: SettingsRecord | null;
  limitKeys: readonly string[];
}): ReconciledSettings {
  const { source, live, record, limitKeys } = input;
  const written = new Map(Object.entries(record?.written ?? {}));
  const mentioned = new Set(record?.mentioned);
  const findings: SettingsFinding[] = [];
  const kept: string[] = [];
  const newlyKept: string[] = [];

  const inLimits = (path: SettingPath): boolean =>
    path[0] !== undefined && limitKeys.includes(path[0]);

  function writtenAtOrBelow(path: SettingPath): [string, string][] {
    const exact = JSON.stringify(path);
    const below = `${exact.slice(0, -1)},`;
    return [...written].filter(
      ([key]) => key === exact || key.startsWith(below),
    );
  }

  function isAsWritten(
    path: SettingPath,
    value: JsonValue | undefined,
  ): boolean {
    const before = writtenAtOrBelow(path);
    const now = value === undefined ? [] : fingerprints(path, value);
    return (
      before.length === now.length &&
      now.every(([key, hash]) => written.get(key) === hash)
    );
  }

  function keep(path: SettingPath, value: JsonValue, reported: boolean): void {
    for (const [key] of fingerprints(path, value)) {
      kept.push(key);
      if (!reported && !mentioned.has(key)) newlyKept.push(key);
    }
  }

  function mergeObjects(
    path: SettingPath,
    sourceObject: JsonObject,
    liveObject: JsonObject,
  ): JsonObject {
    const entries: [string, JsonValue][] = [];
    const keys = new Set([
      ...Object.keys(liveObject),
      ...Object.keys(sourceObject),
    ]);
    for (const key of keys) {
      const merged = merge(
        [...path, key],
        child(sourceObject, key),
        child(liveObject, key),
      );
      if (merged !== undefined) entries.push([key, merged]);
    }
    return Object.fromEntries(entries);
  }

  function merge(
    path: SettingPath,
    sourceValue: JsonValue | undefined,
    liveValue: JsonValue | undefined,
  ): JsonValue | undefined {
    if (sourceValue === undefined)
      return liveValue === undefined
        ? undefined
        : mergeNotInSource(path, liveValue);
    if (liveValue === undefined) {
      reportMissing(path, sourceValue);
      return sourceValue;
    }
    if (isObject(sourceValue) && isObject(liveValue))
      return mergeObjects(path, sourceValue, liveValue);
    if (canonical(sourceValue) === canonical(liveValue)) return liveValue;
    if (record === null || !isAsWritten(path, liveValue))
      findings.push({
        kind: "changed",
        path,
        live: liveValue,
        source: sourceValue,
        isLimit: inLimits(path),
      });
    return sourceValue;
  }

  function reportMissing(path: SettingPath, sourceValue: JsonValue): void {
    if (isContainer(sourceValue) && !written.has(JSON.stringify(path))) {
      for (const [key, item] of Object.entries(sourceValue))
        reportMissing([...path, key], item);
    } else if (record === null || !isAsWritten(path, undefined)) {
      findings.push({ kind: "removed", path, source: sourceValue });
    }
  }

  function mergeNotInSource(
    path: SettingPath,
    liveValue: JsonValue,
  ): JsonValue | undefined {
    // What sits in an object agup wrote empty was put there by someone else.
    const hash = written.get(JSON.stringify(path));
    if (isContainer(liveValue) && (hash ?? EMPTY_OBJECT) === EMPTY_OBJECT) {
      const merged = mergeObjects(path, {}, liveValue);
      return isContainer(merged) ? merged : undefined;
    }
    if (isAsWritten(path, liveValue)) return undefined;

    const isLimit = inLimits(path);
    const wasManaged = writtenAtOrBelow(path).length > 0;
    if (wasManaged)
      findings.push({ kind: "dropped", path, live: liveValue, isLimit });
    else if (isLimit)
      findings.push({ kind: "added-limit", path, live: liveValue });
    if (isLimit) return undefined;
    keep(path, liveValue, wasManaged);
    return liveValue;
  }

  let settings = source;
  if (live !== null) settings = mergeObjects([], source, live);
  else if (record !== null) findings.push({ kind: "file-removed" });

  return {
    settings,
    record: {
      written: Object.fromEntries(
        isContainer(source) ? fingerprints([], source) : [],
      ),
      mentioned: kept,
    },
    findings,
    newlyKept: newlyKept.map(formatPathKey),
  };
}

function formatPath(path: SettingPath): string {
  return path
    .map((key, index) => {
      if (!/^[A-Za-z_$][\w$-]*$/.test(key)) return `[${JSON.stringify(key)}]`;
      return index === 0 ? key : `.${key}`;
    })
    .join("");
}

function formatPathKey(pathKey: string): string {
  return formatPath(JSON.parse(pathKey));
}

// Entries of `from` that `other` lacks, counting duplicates.
function entriesMissingFrom(other: JsonValue[], from: JsonValue[]): string[] {
  const remaining = other.map(canonical);
  return from
    .filter((entry) => {
      const at = remaining.indexOf(canonical(entry));
      if (at === -1) return true;
      remaining.splice(at, 1);
      return false;
    })
    .map((entry) => JSON.stringify(entry));
}

function describeListChange(source: JsonValue[], live: JsonValue[]): string {
  const added = entriesMissingFrom(source, live);
  const removed = entriesMissingFrom(live, source);
  const parts = [
    ...(added.length > 0 ? [`added ${added.join(", ")}`] : []),
    ...(removed.length > 0 ? [`removed ${removed.join(", ")}`] : []),
  ];
  return parts.length > 0 ? parts.join("; ") : "entries reordered";
}

export function describeFinding(finding: SettingsFinding): string {
  if (finding.kind === "file-removed")
    return "the file was removed outside agup; written again.";

  const name = formatPath(finding.path);
  // Environment variables often hold credentials, and this text ends up in
  // terminals and logs.
  const isSecret = finding.path[0] === "env";
  const show = (label: string, value: JsonValue): string =>
    isSecret ? "" : ` ${label}: ${JSON.stringify(value)}.`;

  switch (finding.kind) {
    case "changed": {
      const { live, source, isLimit } = finding;
      const restored = `${name} was changed outside agup; source value restored.`;
      if (isLimit && Array.isArray(live) && Array.isArray(source))
        return `${restored} Outside change: ${describeListChange(source, live)}.`;
      return `${restored}${show("Old", live)}${show("New", source)}`;
    }
    case "removed":
      return `${name} was removed outside agup; source value restored.${isSecret ? "" : " Old: not set."}${show("New", finding.source)}`;
    case "added-limit":
      return `${name} was added outside agup; removed.${show("Old", finding.live)}`;
    case "dropped":
      return `${name} is no longer in the source but was changed outside agup; ${finding.isLimit ? "removed" : "kept"}.${show(finding.isLimit ? "Old" : "Value", finding.live)}`;
  }
}
