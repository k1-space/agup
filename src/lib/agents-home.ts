import { homedir } from "os";
import { join } from "path";

export function resolveAgentsHome(flagValue: string | undefined): string {
  if (flagValue) return flagValue;
  if (process.env["AGENTS_HOME"]) return process.env["AGENTS_HOME"];
  return join(homedir(), ".config", "agents");
}
