import { homedir } from "os";
import { join } from "path";
import { runSync, type SyncConfig, type SyncResult } from "../lib/sync";
import {
  syncLocal,
  SyncLocalError,
  type SyncLocalConfig,
  type SyncLocalResult,
} from "../lib/sync-local";
export { SyncLocalError };
import { resolveAgentsHome } from "../lib/agents-home";

export type SyncArgs = {
  agentsHome?: string;
  cacheDir?: string;
  homeDir?: string;
  stateDir?: string;
};

export function sync(argv: string[] = [], defaults: SyncArgs = {}): SyncResult | SyncLocalResult {
  let dryRun = false;
  let force = false;
  let local = false;
  let homeFlag: string | undefined;
  let projectFlag: string | undefined;
  let agents: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") dryRun = true;
    else if (arg === "--force") force = true;
    else if (arg === "--local") local = true;
    else if (arg === "--home") {
      const next = argv[i + 1];
      if (!next) throw new SyncArgError("--home requires a path");
      homeFlag = next;
      i++;
    } else if (arg === "--project") {
      const next = argv[i + 1];
      if (!next) throw new SyncArgError("--project requires a path");
      projectFlag = next;
      i++;
    } else if (arg === "--agent") {
      const next = argv[i + 1];
      if (!next) throw new SyncArgError("--agent requires a value");
      agents = [next];
      i++;
    }
  }

  if (local) {
    const localConfig: SyncLocalConfig = {
      agentsHome: resolveAgentsHome(homeFlag, defaults.agentsHome),
      projectRoot: projectFlag ?? process.cwd(),
      dryRun,
      force,
    };

    const result = syncLocal(localConfig);

    if (dryRun) {
      for (const action of result.actions) console.log(action);
      return result;
    }
    for (const s of result.skipped) console.warn(`SKIP ${s} (use --force)`);
    for (const stem of result.collisions)
      console.warn(`COLLISION: ${stem} exists in both base and claude rules; claude wins`);
    console.log(`${result.changed.length} rules synced to .claude/rules/`);
    return result;
  }

  const config: SyncConfig = {
    agentsHome: resolveAgentsHome(homeFlag, defaults.agentsHome),
    cacheDir: defaults.cacheDir ?? join(homedir(), ".cache", "agup", ".out"),
    homeDir: defaults.homeDir ?? homedir(),
    stateDir: defaults.stateDir ?? join(homedir(), ".local", "state", "agup"),
    dryRun,
    force,
    agents,
  };

  const result = runSync(config);

  for (const w of result.warnings) console.warn(`warning: ${w}`);
  for (const e of result.errors) console.error(`error: ${e}`);
  if (result.errors.length > 0) process.exitCode = 1;

  if (dryRun) {
    for (const action of result.actions) console.log(action);
    return result;
  }
  for (const s of result.skipped) console.warn(`SKIP ${s} (use --force)`);
  console.log(`sync complete: ${result.changed.length} changed, ${result.skipped.length} skipped`);
  return result;
}

export class SyncArgError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SyncArgError";
  }
}
