import { homedir } from "os";
import { join } from "path";
import { runSync } from "../lib/sync";

type Tool = "claude" | "codex" | "gemini";

export function sync(argv: string[] = []): void {
  let dryRun = false;
  let force = false;
  let agentsHome = process.env["AGENTS_HOME"] ?? join(homedir(), ".config", "agents");
  let tools: Tool[] = ["claude", "codex", "gemini"];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") dryRun = true;
    else if (arg === "--force") force = true;
    else if (arg === "--home") {
      const next = argv[i + 1];
      if (!next) throw new SyncArgError("--home requires a path");
      agentsHome = next;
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

  const claudeDir = join(homedir(), ".claude");
  const stateDir = join(homedir(), ".local", "state", "agup");

  const result = runSync({ agentsHome, claudeDir, stateDir, dryRun, force, tools });

  if (dryRun) {
    for (const action of result.actions) console.log(action);
    return;
  }
  for (const s of result.skipped) console.warn(`SKIP ${s} (no sentinel; use --force)`);
  console.log(`sync complete: ${result.changed.length} changed, ${result.skipped.length} skipped`);
}

export class SyncArgError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SyncArgError";
  }
}
