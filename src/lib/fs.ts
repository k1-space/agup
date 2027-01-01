import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  symlinkSync,
  unlinkSync,
  lstatSync,
  readlinkSync,
  chmodSync,
} from "fs";
import { dirname } from "path";

export type JsonValue =
  string | number | boolean | null | JsonObject | JsonArray;
export type JsonObject = { [key: string]: JsonValue };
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
    throw new ParseError(
      `invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  if (!isJsonObject(parsed))
    throw new ParseError(
      `expected JSON object, got ${Array.isArray(parsed) ? "array" : typeof parsed}`,
    );
  return parsed;
}

// Reads a settings file that may hold credentials. The parser's own message
// quotes the text it choked on, so it must not reach the error.
export function readSettingsObject(filePath: string): JsonObject {
  const raw = readFileSync(filePath, "utf8");
  try {
    return parseJsonObject(raw);
  } catch (err) {
    if (!(err instanceof ParseError)) throw err;
    throw new ParseError(
      `${filePath} is not a valid JSON object; settings were left unchanged. Fix the file and sync again.`,
    );
  }
}

// The machine paths canonical Claude settings may reference. Only these: they
// are fixed for the tree being written. Any other variable (e.g. $TMPDIR in
// sandbox.allowWrite) is resolved by the tool at runtime, per session, and
// must reach it unchanged (ADR 0007).
export type MachinePaths = { home: string; cacheHome: string };

const MACHINE_PATH_REFERENCE =
  /\$\{(HOME|XDG_CACHE_HOME)\}|\$(HOME|XDG_CACHE_HOME)(?![A-Za-z0-9_])/g;

function resolveMachinePaths(value: JsonValue, paths: MachinePaths): JsonValue {
  if (typeof value === "string")
    return value.replace(MACHINE_PATH_REFERENCE, (_, braced, bare) =>
      (braced ?? bare) === "HOME" ? paths.home : paths.cacheHome,
    );
  if (Array.isArray(value))
    return value.map((item) => resolveMachinePaths(item, paths));
  if (isJsonObject(value)) return resolveSettings(value, paths);
  return value;
}

export function resolveSettings(
  settings: JsonObject,
  paths: MachinePaths,
): JsonObject {
  return Object.fromEntries(
    Object.entries(settings).map(([key, value]) => [
      key,
      resolveMachinePaths(value, paths),
    ]),
  );
}

export function wouldChangeFile(filePath: string, content: string): boolean {
  return !existsSync(filePath) || readFileSync(filePath, "utf8") !== content;
}

export function writeFileIfChanged(filePath: string, content: string): boolean {
  if (!wouldChangeFile(filePath, content)) return false;
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf8");
  return true;
}

export function writeExecutableFileIfChanged(
  filePath: string,
  content: string,
  mode: number,
): boolean {
  const changed = writeFileIfChanged(filePath, content);
  chmodSync(filePath, mode);
  return changed;
}

// Signals a non-symlink file occupying linkPath so the caller can decide
// how to warn/skip instead of the file silently disappearing.
export class RegularFileConflictError extends Error {
  constructor(public readonly path: string) {
    super(`refusing to replace regular file at ${path} without --force`);
  }
}

export function ensureSymlink(
  target: string,
  linkPath: string,
  force = false,
): boolean {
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
