import { existsSync } from "fs";
import { join } from "path";

function codexHome(homeDir: string): string {
  return process.env.CODEX_HOME ?? join(homeDir, ".codex");
}

// Codex delivers the composed global AGENTS.md to the model whole, verified
// up to 512 KB (plans/v0.3/decision-codex-byte-budget-spike.md). The 32768-byte
// truncation cap Codex does enforce applies only to its project-level AGENTS.md
// chain, which agup's global-only design never produces.
export function codexSyncWarnings(composed: string, homeDir: string): string[] {
  const warnings: string[] = [];

  const overridePath = join(codexHome(homeDir), "AGENTS.override.md");
  if (existsSync(overridePath)) {
    warnings.push(
      `Codex AGENTS.override.md at ${overridePath} fully replaces the agup-managed AGENTS.md (Codex applies the override instead of merging). Remove it, or set CODEX_HOME to check an alternate Codex home.`,
    );
  }

  return warnings;
}
