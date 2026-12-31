import { homedir } from "os";
import { join } from "path";
import { runSync, type SyncConfig, type SyncResult } from "../lib/sync";
import { renderSyncReport, type SyncLevel } from "../lib/sync-report";
import { resolveAgentsHome } from "../lib/agents-home";
import { resolveOutputRoot } from "../lib/output-root";
import { resolveCacheHome } from "../lib/cache-home";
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
  // Stacking count: -v=1, -vv=2, -vvv+ caps at debug. `quiet` is a separate
  // axis so it can be rejected when combined with any verbose flag.
  let verbosity = 0;
  let quiet = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === undefined) continue;
    if (arg === "--dry-run") dryRun = true;
    else if (arg === "--force") force = true;
    else if (arg === "-q" || arg === "--quiet") quiet = true;
    else if (arg === "--verbose") verbosity += 1;
    else if (arg === "--debug") verbosity = Math.max(verbosity, 2);
    else if (/^-v+$/.test(arg)) verbosity += arg.length - 1;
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
      throw new SyncArgError(
        `unknown option '${arg}' (see 'agup sync --help')`,
      );
    } else {
      const hint = arg === "help" ? " — did you mean '--help'?" : "";
      throw new SyncArgError(
        `unexpected argument '${arg}'${hint} (see 'agup sync --help')`,
      );
    }
  }

  if (quiet && verbosity > 0) {
    throw new SyncArgError("--quiet cannot be combined with --verbose/--debug");
  }
  const level: SyncLevel = quiet
    ? "quiet"
    : verbosity >= 2
      ? "debug"
      : verbosity === 1
        ? "verbose"
        : "default";

  const outRoot = resolveOutputRoot(outFlag);
  const homeDir = outRoot ?? defaults.homeDir ?? homedir();
  const config: SyncConfig = {
    agentsHome: resolveAgentsHome(homeFlag, defaults.agentsHome),
    cacheDir: outRoot
      ? join(outRoot, ".cache", "agup", ".out")
      : (defaults.cacheDir ?? join(homedir(), ".cache", "agup", ".out")),
    homeDir,
    stateDir: outRoot
      ? join(outRoot, ".local", "state", "agup")
      : (defaults.stateDir ?? join(homedir(), ".local", "state", "agup")),
    dryRun,
    force,
    agents,
    now: new Date().toISOString(),
    cacheHome: resolveCacheHome(homeDir, outRoot),
  };

  const result = runSync(config);

  const report = renderSyncReport(result, {
    level,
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
