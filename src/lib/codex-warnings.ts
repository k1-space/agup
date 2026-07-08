import { existsSync } from "fs";
import { join } from "path";

// Codex silently truncates any single composed AGENTS.md past this per-file
// budget, verified against the installed Codex build (not Codex docs).
const CODEX_FILE_BUDGET_BYTES = 32768;
// Warn at 90% so the operator can act before an edit tips it over.
const CODEX_BUDGET_WARN_BYTES = 29491;

function codexHome(homeDir: string): string {
  return process.env.CODEX_HOME ?? join(homeDir, ".codex");
}

export function codexSyncWarnings(composed: string, homeDir: string): string[] {
  const warnings: string[] = [];

  const overridePath = join(codexHome(homeDir), "AGENTS.override.md");
  if (existsSync(overridePath)) {
    warnings.push(
      `Codex AGENTS.override.md at ${overridePath} fully replaces the agup-managed AGENTS.md (Codex applies the override instead of merging). Remove it, or set CODEX_HOME to check an alternate Codex home.`,
    );
  }

  const bytes = Buffer.byteLength(composed, "utf8");
  if (bytes >= CODEX_BUDGET_WARN_BYTES) {
    warnings.push(
      `composed Codex AGENTS.md is ${bytes} B, at or above 90% of Codex's ${CODEX_FILE_BUDGET_BYTES} B per-file budget; Codex truncates past the budget with no signal. Split instructions before it overflows.`,
    );
  }

  return warnings;
}
