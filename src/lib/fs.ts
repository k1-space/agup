import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  symlinkSync,
  unlinkSync,
  lstatSync,
  readlinkSync,
} from "fs";
import { dirname } from "path";

type JsonValue = string | number | boolean | null | JsonObject | JsonArray;
type JsonObject = { [key: string]: JsonValue };
type JsonArray = JsonValue[];

export function isErrnoException(err: unknown): err is NodeJS.ErrnoException {
  return err instanceof Error && "code" in err;
}

function isJsonObject(v: unknown): v is JsonObject {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export class ParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ParseError";
  }
}

export function parseJsonObject(raw: string): JsonObject {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new ParseError(`invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (!isJsonObject(parsed))
    throw new ParseError(
      `expected JSON object, got ${Array.isArray(parsed) ? "array" : typeof parsed}`,
    );
  return parsed;
}

export function deepMergeJson(base: JsonObject, patch: JsonObject): JsonObject {
  const result: JsonObject = { ...base };
  for (const key of Object.keys(patch)) {
    const bv = base[key];
    const pv = patch[key];
    if (pv === undefined) continue;
    if (Array.isArray(bv) && Array.isArray(pv)) {
      const merged = [...bv];
      for (const item of pv) {
        if (!merged.some((existing) => jsonDeepEqual(existing, item))) merged.push(item);
      }
      result[key] = merged;
    } else if (isObject(bv) && isObject(pv)) {
      result[key] = deepMergeJson(bv, pv);
    } else {
      result[key] = pv;
    }
  }
  return result;
}

function isObject(v: JsonValue | undefined): v is JsonObject {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function jsonDeepEqual(a: JsonValue | undefined, b: JsonValue | undefined): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((v, i) => jsonDeepEqual(v, b[i]))
    );
  }
  if (isObject(a) && isObject(b)) {
    const aKeys = Object.keys(a);
    return (
      aKeys.length === Object.keys(b).length &&
      aKeys.every((k) => k in b && jsonDeepEqual(a[k], b[k]))
    );
  }
  return false;
}

export function mergeJsonSettings(source: string, existing: string): string {
  const canonical = parseJsonObject(source);
  const base = existing.trim() === "" ? {} : parseJsonObject(existing);
  return JSON.stringify(deepMergeJson(base, canonical), null, 2) + "\n";
}

// Owned settings are authored solely by agup: the target is replaced with the
// canonical source, never merged, so deletions and moves converge by
// construction (target ≡ source). Validates the source is a JSON object
// (throws on malformed source) and normalizes to 2-space indent.
export function serializeOwnedSettings(source: string): string {
  return JSON.stringify(parseJsonObject(source), null, 2) + "\n";
}

export function writeFileIfChanged(filePath: string, content: string): boolean {
  if (existsSync(filePath)) {
    const existing = readFileSync(filePath, "utf8");
    if (existing === content) return false;
  }
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf8");
  return true;
}

// Signals a non-symlink file occupying linkPath so the caller can decide
// how to warn/skip instead of the file silently disappearing.
export class RegularFileConflictError extends Error {
  constructor(public readonly path: string) {
    super(`refusing to replace regular file at ${path} without --force`);
  }
}

export function ensureSymlink(target: string, linkPath: string, force = false): boolean {
  const stat = lstatSync(linkPath, { throwIfNoEntry: false });
  if (stat) {
    if (stat.isSymbolicLink()) {
      const current = readlinkSync(linkPath);
      if (current === target) return false;
    } else if (!force) {
      throw new RegularFileConflictError(linkPath);
    }
    unlinkSync(linkPath);
  }
  mkdirSync(dirname(linkPath), { recursive: true });
  symlinkSync(target, linkPath);
  return true;
}
