export type EffortTarget = "codex" | "claude";

// Codex ships model_reasoning_effort straight to the API without local
// validation, so a typo only fails at call time; agup validates against this
// set before writing. Claude additionally accepts any integer token budget.
const CODEX_EFFORTS: ReadonlySet<string> = new Set([
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
]);
const CLAUDE_EFFORTS: ReadonlySet<string> = new Set([
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
]);

export function isValidEffort(target: EffortTarget, value: string): boolean {
  if (target === "codex") return CODEX_EFFORTS.has(value);
  return CLAUDE_EFFORTS.has(value) || /^-?\d+$/.test(value);
}
