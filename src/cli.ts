import { sync, SyncArgError, SyncLocalError } from "./commands/sync";
import pkg from "../package.json";

const VERSION = pkg.version;

const HELP = `agup — keep AI-agent tools in sync

Usage: agup <command> [options]

Commands:
  sync     Sync canonical source to ~/.claude/, ~/.codex/, ~/.gemini/
  sync --local  Copy rules into the current project's .claude/rules/

Options:
  --version  Print version
  --help     Print this help`;

const SYNC_HELP = `agup sync — sync agent config

Usage: agup sync [options]

Options:
  --local            Copy rules into <project>/.claude/rules/ instead of global sync
  --project <path>   Project root for --local (default: cwd)
  --home <path>      Override $AGENTS_HOME
  --agent <name>     Sync a single agent only (global mode)
  --dry-run          Print actions without writing
  --force            Overwrite files not managed by agup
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
      if (err instanceof SyncArgError || err instanceof SyncLocalError) {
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
