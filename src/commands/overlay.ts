import { homedir } from "os";
import { join } from "path";
import { runOverlay } from "../lib/overlay";
import { resolveAgentsHome } from "../lib/agents-home";

type Tool = "claude" | "codex" | "gemini";

export class OverlayArgError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OverlayArgError";
  }
}

export function overlay(argv: string[] = [], cwd: string = process.cwd()): void {
  let dryRun = false;
  let homeFlag: string | undefined;
  let tools: Tool[] = ["claude"];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") dryRun = true;
    else if (arg === "--home") {
      const next = argv[i + 1];
      if (!next) throw new OverlayArgError("--home requires a path");
      homeFlag = next;
      i++;
    } else if (arg === "--tool") {
      const next = argv[i + 1];
      if (!next) throw new OverlayArgError("--tool requires a value");
      if (next !== "claude" && next !== "codex" && next !== "gemini") {
        throw new OverlayArgError(`unknown tool: ${next}`);
      }
      tools = [next];
      i++;
    }
  }

  const stateDir = join(homedir(), ".local", "state", "agup");
  const result = runOverlay({
    agentsHome: resolveAgentsHome(homeFlag),
    repoDir: cwd,
    stateDir,
    dryRun,
    tools,
  });

  if (dryRun) {
    for (const action of result.actions) console.log(action);
    return;
  }
  for (const s of result.skipped)
    console.warn(`SKIP ${s} (no agup sentinel; remove manually or run with --force)`);
  console.log(
    `overlay complete: ${result.changed.length} changed, ${result.skipped.length} skipped`,
  );
}
