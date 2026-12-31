import { parseJsonObject } from "./fs";

export type JsonFootprint = {
  paths: string[];
};

type JsonObject = { [key: string]: unknown };

function isObject(val: unknown): val is JsonObject {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function isStringArray(val: unknown): val is string[] {
  return Array.isArray(val) && val.every((item) => typeof item === "string");
}

function collectPaths(obj: JsonObject, prefix = ""): string[] {
  const paths: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const currentPath = prefix ? `${prefix}.${key}` : key;
    if (isObject(value)) {
      paths.push(...collectPaths(value, currentPath));
    } else {
      paths.push(currentPath);
    }
  }
  return paths;
}

function getPath(obj: JsonObject, pathSegments: string[]): unknown {
  let current: unknown = obj;
  for (const segment of pathSegments) {
    if (!isObject(current)) return undefined;
    current = current[segment];
  }
  return current;
}

function setPath(
  obj: JsonObject,
  pathSegments: string[],
  value: unknown,
): void {
  if (pathSegments.length === 0) return;
  let current: JsonObject = obj;
  for (let i = 0; i < pathSegments.length - 1; i++) {
    const segment = pathSegments[i];
    if (segment === undefined) continue;
    const next = current[segment];
    if (!isObject(next)) {
      const created: JsonObject = {};
      current[segment] = created;
      current = created;
    } else {
      current = next;
    }
  }
  const lastSegment = pathSegments[pathSegments.length - 1];
  if (lastSegment !== undefined) {
    current[lastSegment] = value;
  }
}

function deletePath(obj: JsonObject, pathSegments: string[]): void {
  if (pathSegments.length === 0) return;
  const parents: { obj: JsonObject; key: string }[] = [];
  let current: JsonObject = obj;
  for (let i = 0; i < pathSegments.length - 1; i++) {
    const segment = pathSegments[i];
    if (segment === undefined) continue;
    const next = current[segment];
    if (!isObject(next)) return;
    parents.push({ obj: current, key: segment });
    current = next;
  }
  const lastSegment = pathSegments[pathSegments.length - 1];
  if (lastSegment !== undefined) {
    delete current[lastSegment];
  }

  // Clean up empty parent objects created along the path
  for (let i = parents.length - 1; i >= 0; i--) {
    const entry = parents[i];
    if (entry === undefined) continue;
    const { obj: parent, key } = entry;
    const child = parent[key];
    if (isObject(child) && Object.keys(child).length === 0) {
      delete parent[key];
    }
  }
}

export function mergeJsonSettings(
  source: string,
  existing: string,
  previousFootprint?: unknown,
  _timestamp?: string,
): { content: string; footprint: JsonFootprint } {
  const sourceObj = parseJsonObject(source);
  const targetObj =
    existing.trim().length === 0 ? {} : parseJsonObject(existing);

  const currentPaths = collectPaths(sourceObj);

  // If previous footprint exists, delete any previously managed paths that no longer exist in source
  if (isObject(previousFootprint) && isStringArray(previousFootprint.paths)) {
    const previousPaths = previousFootprint.paths;
    const currentPathSet = new Set(currentPaths);
    for (const prevPath of previousPaths) {
      if (!currentPathSet.has(prevPath)) {
        deletePath(targetObj, prevPath.split("."));
      }
    }
  }

  // Set all current canonical paths into target
  for (const path of currentPaths) {
    const segments = path.split(".");
    const value = getPath(sourceObj, segments);
    setPath(targetObj, segments, value);
  }

  return {
    content: JSON.stringify(targetObj, null, 2) + "\n",
    footprint: { paths: currentPaths },
  };
}
