export function resolveOutputRoot(flagValue: string | undefined): string | undefined {
  if (flagValue) return flagValue;
  if (process.env["AGUP_OUT"]) return process.env["AGUP_OUT"];
  return undefined;
}
