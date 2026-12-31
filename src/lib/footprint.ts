import { readFileSync, existsSync } from "fs";
import { ParseError, writeFileIfChanged } from "./fs";

// Per-target provenance store: absolute target path → the opaque footprint the
// owning adapter emitted for it last sync. sync.ts persists and replays these
// blobs without inspecting them; the adapter owns their schema.
type FootprintStore = { [targetPath: string]: unknown };

function isFootprintStore(v: unknown): v is FootprintStore {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseStore(raw: string): FootprintStore {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new ParseError(
      `invalid JSON in settings-footprints.json: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  if (!isFootprintStore(parsed)) {
    throw new ParseError("settings-footprints.json must be a JSON object");
  }
  return parsed;
}

function readStore(storePath: string): FootprintStore {
  if (!existsSync(storePath)) return {};
  return parseStore(readFileSync(storePath, "utf8"));
}

export function readFootprint(storePath: string, targetPath: string): unknown {
  return readStore(storePath)[targetPath];
}

export function writeFootprint(
  storePath: string,
  targetPath: string,
  footprint: unknown,
): void {
  const store = readStore(storePath);
  store[targetPath] = footprint;
  writeFileIfChanged(storePath, JSON.stringify(store, null, 2) + "\n");
}
