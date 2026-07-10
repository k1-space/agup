import { homedir } from "os";
import { join } from "path";
import { runSync, type SyncConfig, type SyncResult } from "../lib/sync";
import { resolveAgentsHome } from "../lib/agents-home";
import { resolveOutputRoot } from "../lib/output-root";
import { ADAPTERS } from "../lib/adapter";

export type SyncArgs = {
  agentsHome?: string;
  cacheDir?: string;
  homeDir?: string;
  stateDir?: string;
};

export function sync(argv: string[] = [], defaults: SyncArgs = {}): SyncResult {
  let dryRun = false;
  let force = false;
  let homeFlag: string | undefined;
  let outFlag: string | undefined;
  let agents: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === undefined) continue;
    if (arg === "--dry-run") dryRun = true;
    else if (arg === "--force") force = true;
    else if (arg === "--home") {
      const next = argv[i + 1];
      if (!next) throw new SyncArgError("--home requires a path");
      homeFlag = next;
      i++;
    } else if (arg === "--out") {
      const next = argv[i + 1];
      if (!next) throw new SyncArgError("--out requires a path");
      outFlag = next;
      i++;
    } else if (arg === "--agent") {
      const next = argv[i + 1];
      if (!next) throw new SyncArgError("--agent requires a value");
      const validNames = ADAPTERS.map((a) => a.name);
      if (!validNames.includes(next)) {
        throw new SyncArgError(
          `unknown agent "${next}" — valid agents are: ${validNames.join(", ")}`,
        );
      }
      agents = [next];
      i++;
    } else if (arg.startsWith("-")) {
      throw new SyncArgError(`unknown option '${arg}' (see 'agup sync --help')`);
    } else {
      const hint = arg === "help" ? " — did you mean '--help'?" : "";
      throw new SyncArgError(`unexpected argument '${arg}'${hint} (see 'agup sync --help')`);
    }
  }

  const outRoot = resolveOutputRoot(outFlag);
  const config: SyncConfig = {
    agentsHome: resolveAgentsHome(homeFlag, defaults.agentsHome),
    cacheDir: outRoot
      ? join(outRoot, ".cache", "agup", ".out")
      : (defaults.cacheDir ?? join(homedir(), ".cache", "agup", ".out")),
    homeDir: outRoot ?? defaults.homeDir ?? homedir(),
    stateDir: outRoot
      ? join(outRoot, ".local", "state", "agup")
      : (defaults.stateDir ?? join(homedir(), ".local", "state", "agup")),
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
