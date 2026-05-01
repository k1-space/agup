import { sync, SyncArgError, SyncLocalError } from "./commands/sync";
import pkg from "../package.json";

const VERSION = pkg.version;

const HELP = `agup — keep AI-agent tools in sync

Usage: agup <command> [options]

Commands:
  sync     Sync canonical source to ~/.claude/, ~/.codex/, ~/.gemini/

Options:
  --version  Print version
  --help     Print this help`;

const [, , cmd, ...cmdArgs] = process.argv;

switch (cmd) {
  case "sync":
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
