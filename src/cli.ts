import { sync, SyncArgError } from "./commands/sync";
import { overlay, OverlayArgError } from "./commands/overlay";
import { clean, CleanArgError } from "./commands/clean";

const VERSION = "0.1.0";

const HELP = `agup — keep AI-agent tools in sync

Usage: agup <command> [options]

Commands:
  sync     Sync canonical source to ~/.claude/, ~/.codex/, ~/.gemini/
  overlay  Drop per-project local overlay into current repo
  clean    Remove agup-managed files

Options:
  --version  Print version
  --help     Print this help`;

const [, , cmd, ...cmdArgs] = process.argv;

switch (cmd) {
  case "sync":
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
  case "overlay":
    try {
      overlay(cmdArgs);
    } catch (err) {
      if (err instanceof OverlayArgError) {
        console.error(`error: ${err.message}`);
        process.exit(1);
      }
      throw err;
    }
    break;
  case "clean":
    try {
      clean(cmdArgs);
    } catch (err) {
      if (err instanceof CleanArgError) {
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
