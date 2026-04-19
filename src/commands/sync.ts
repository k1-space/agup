import { homedir } from "os";
import { join } from "path";
import { runSync, type SyncConfig, type SyncResult } from "../lib/sync";
import { resolveAgentsHome } from "../lib/agents-home";

type Tool = "claude" | "codex" | "gemini";

export type SyncArgs = {
  agentsHome?: string;
  claudeDir?: string;
  stateDir?: string;
};

export function sync(argv: string[] = [], defaults: SyncArgs = {}): SyncResult {
  let dryRun = false;
  let force = false;
  let homeFlag: string | undefined;
  let tools: Tool[] = ["claude"];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") dryRun = true;
    else if (arg === "--force") force = true;
    else if (arg === "--home") {
      const next = argv[i + 1];
      if (!next) throw new SyncArgError("--home requires a path");
      homeFlag = next;
      i++;
    } else if (arg === "--tool") {
      const next = argv[i + 1];
      if (!next) throw new SyncArgError("--tool requires a value");
      if (next !== "claude" && next !== "codex" && next !== "gemini") {
        throw new SyncArgError(`unknown tool: ${next}`);
      }
      tools = [next];
      i++;
    }
  }

  const config: SyncConfig = {
    agentsHome: resolveAgentsHome(homeFlag, defaults.agentsHome),
    claudeDir: defaults.claudeDir ?? join(homedir(), ".claude"),
    stateDir: defaults.stateDir ?? join(homedir(), ".local", "state", "agup"),
    dryRun,
    force,
    tools,
  };

  const result = runSync(config);

  if (dryRun) {
    for (const action of result.actions) console.log(action);
    return result;
  }
  for (const s of result.skipped) console.warn(`SKIP ${s} (no sentinel; use --force)`);
  console.log(`sync complete: ${result.changed.length} changed, ${result.skipped.length} skipped`);
  return result;
}

export class SyncArgError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SyncArgError";
  }
}
