import { sync, SyncArgError } from "./commands/sync";
import pkg from "../package.json";
import { formatVersion } from "./lib/version";

// Substituted at compile time via `bun build --define` (see package.json's
// "build" script and .github/workflows/release.yml); left undefined for
// `bun run`/`bun test`, where cli.ts executes uncompiled.
declare const GIT_DESCRIBE: string;
const gitDescribe =
  typeof GIT_DESCRIBE === "undefined" ? "unknown" : GIT_DESCRIBE;
const VERSION = formatVersion(pkg.version, gitDescribe);

const HELP = `agup — keep AI agents in sync

Usage: agup <command> [options]

Commands:
  sync     Sync canonical source to ~/.claude/, ~/.codex/, ~/.gemini/, ~/.gemini/config/

Options:
  --version  Print version
  --help     Print this help`;

const SYNC_HELP = `agup sync — sync agent config

Usage: agup sync [options]

Options:
  --home <path>      Override $AGENTS_HOME
  --out <path>       Override $AGUP_OUT — redirect writes under <path>
  --agent <name>     Sync a single agent only
  --dry-run          Print actions without writing
  --force            Overwrite files not managed by agup
  -v, --verbose      Show source → target, unchanged files, resolved roots
  -vv, --debug       Add a full per-step trace (reads, symlinks, manifest)
  -q, --quiet        Only warnings and errors
  --help             Print this help`;

const [, , cmd, ...cmdArgs] = process.argv;

switch (cmd) {
  case "sync":
    if (cmdArgs.includes("--help") || cmdArgs.includes("-h")) {
      console.log(SYNC_HELP);
      break;
    }
    try {
      sync(cmdArgs);
    } catch (err) {
      if (err instanceof SyncArgError) {
        console.error(`error: ${err.message}`);
        process.exit(1);
      }
      throw err;
    }
    break;
  case "--version":
  case "-v":
    console.log(VERSION);
    break;
  case "--help":
  case "-h":
  case undefined:
    console.log(HELP);
    break;
  default:
    console.error(`Unknown command: ${cmd}\n`);
    console.error(HELP);
    process.exit(1);
}
