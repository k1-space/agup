import { readFileSync, existsSync } from "fs";
import { ParseError, writeFileIfChanged } from "./fs";

// What each settings file's planner remembered at the last sync, by the file's
// absolute path. Only the planner knows the shape of its own entry.
type LastSyncStore = { [targetPath: string]: unknown };

function isLastSyncStore(v: unknown): v is LastSyncStore {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseStore(raw: string): LastSyncStore {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new ParseError(
      `invalid JSON in settings-footprints.json: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  if (!isLastSyncStore(parsed)) {
    throw new ParseError("settings-footprints.json must be a JSON object");
  }
  return parsed;
}

function readStore(storePath: string): LastSyncStore {
  if (!existsSync(storePath)) return {};
  return parseStore(readFileSync(storePath, "utf8"));
}

export function readLastSync(storePath: string, targetPath: string): unknown {
  return readStore(storePath)[targetPath];
}

export function writeLastSync(
  storePath: string,
  targetPath: string,
  lastSync: unknown,
): void {
  const store = readStore(storePath);
  store[targetPath] = lastSync;
  writeFileIfChanged(storePath, JSON.stringify(store, null, 2) + "\n");
}
