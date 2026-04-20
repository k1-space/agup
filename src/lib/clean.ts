import { readFileSync } from "fs";
import { SENTINEL } from "./compose";

export function isOwnedFile(filePath: string): boolean {
  try {
    const content = readFileSync(filePath, "utf8");
    return content.startsWith(SENTINEL);
  } catch {
    return false;
  }
}
