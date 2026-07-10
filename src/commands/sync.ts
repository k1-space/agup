import { homedir } from "os";
import { join } from "path";
import { runSync, type SyncConfig, type SyncResult } from "../lib/sync";
import { renderSyncReport } from "../lib/sync-report";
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

  const report = renderSyncReport(result, {
    level: "default",
    dryRun,
    roots: {
      agentsHome: config.agentsHome,
      out: config.homeDir,
      cache: config.cacheDir,
      manifest: join(config.stateDir, "managed-files.json"),
    },
    agents: agents.length > 0 ? agents : ADAPTERS.map((a) => a.name),
  });
  for (const line of report.stderr) console.error(line);
  for (const line of report.stdout) console.log(line);
  if (result.errors.length > 0) process.exitCode = 1;

  return result;
}

export class SyncArgError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SyncArgError";
  }
}
