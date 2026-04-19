import { homedir } from "os";
import { join } from "path";
import { createInterface } from "readline";
import { runClean, type CleanConfig } from "../lib/clean";

export type CleanArgs = {
  stateDir?: string;
};

export class CleanArgError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CleanArgError";
  }
}

async function confirmForce(): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question("--force will delete files without sentinel. Proceed? [y/N] ", (answer) => {
      rl.close();
      resolve(answer.toLowerCase() === "y");
    });
  });
}

export async function clean(argv: string[] = [], defaults: CleanArgs = {}): Promise<void> {
  let dryRun = false;
  let force = false;
  let global = false;
  let repo: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") dryRun = true;
    else if (arg === "--force") force = true;
    else if (arg === "--global") global = true;
    else if (arg === "--repo") {
      const next = argv[i + 1];
      if (!next) throw new CleanArgError("--repo requires an absolute path");
      repo = next;
      i++;
    }
  }

  if (force && !dryRun) {
    const confirmed = await confirmForce();
    if (!confirmed) {
      console.log("Aborted.");
      return;
    }
  }

  const config: CleanConfig = {
    stateDir: defaults.stateDir ?? join(homedir(), ".local", "state", "agup"),
    mode: global ? "global" : "repo",
    repoDir: repo ?? process.cwd(),
    dryRun,
    force,
  };

  const result = runClean(config);

  if (dryRun) {
    for (const action of result.actions) console.log(action);
    return;
  }
  for (const s of result.skipped) console.warn(`SKIP ${s} (no sentinel; use --force)`);
  console.log(
    `clean complete: ${result.removed.length} removed, ${result.restored.length} restored, ${result.skipped.length} skipped`,
  );
}
