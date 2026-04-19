import { readFileSync, existsSync } from "fs";
import { writeFileIfChanged } from "./fs";

type Manifest = { files: string[] };

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((item) => typeof item === "string");
}

function parseManifest(raw: string): Manifest {
  const parsed: unknown = JSON.parse(raw);
  if (
    typeof parsed === "object" &&
    parsed !== null &&
    "files" in parsed &&
    isStringArray(parsed.files)
  ) {
    return { files: parsed.files };
  }
  return { files: [] };
}

export function readManifest(manifestPath: string): Manifest {
  if (!existsSync(manifestPath)) return { files: [] };
  return parseManifest(readFileSync(manifestPath, "utf8"));
}

export function writeManifest(manifestPath: string, manifest: Manifest): void {
  writeFileIfChanged(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}

export function addToManifest(manifestPath: string, filePath: string): void {
  const manifest = readManifest(manifestPath);
  if (!manifest.files.includes(filePath)) {
    manifest.files.push(filePath);
    writeManifest(manifestPath, manifest);
  }
}
