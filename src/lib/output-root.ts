import { resolve } from "path";

// Symlink targets are stored as literal strings and resolved relative to the
// symlink's own directory at read time, not the cwd sync ran from — a
// relative --out/$AGUP_OUT value must be made absolute here or every
// symlink written under it points nowhere.
export function resolveOutputRoot(
  flagValue: string | undefined,
): string | undefined {
  if (flagValue) return resolve(flagValue);
  if (process.env["AGUP_OUT"]) return resolve(process.env["AGUP_OUT"]);
  return undefined;
}
