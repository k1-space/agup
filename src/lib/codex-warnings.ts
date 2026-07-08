// Codex silently truncates any single composed AGENTS.md past this per-file
// budget, verified against the installed Codex build (not Codex docs).
const CODEX_FILE_BUDGET_BYTES = 32768;
// Warn at 90% so the operator can act before an edit tips it over.
const CODEX_BUDGET_WARN_BYTES = 29491;

export function codexSyncWarnings(composed: string): string[] {
  const warnings: string[] = [];

  const bytes = Buffer.byteLength(composed, "utf8");
  if (bytes >= CODEX_BUDGET_WARN_BYTES) {
    warnings.push(
      `composed Codex AGENTS.md is ${bytes} B, at or above 90% of Codex's ${CODEX_FILE_BUDGET_BYTES} B per-file budget; Codex truncates past the budget with no signal. Split instructions before it overflows.`,
    );
  }

  return warnings;
}
