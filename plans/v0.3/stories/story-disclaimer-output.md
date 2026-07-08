---
slug: disclaimer-output
parent: agup-v0-3-agent-surface-parity
use_case_ref: "step 5"
type: technical
status: ready
blocked_by: []
blocks: []
related: [local-delivery-model, guardrails-silent-defeat-warnings]
migration: none
tracker_ids: {github: 50}
---

# Emit a per-agent disclaimer for undelivered surfaces

## Goal
As the operator maintaining one canonical agent-config source for Claude, Codex, and Gemini, I want each sync run to emit a per-agent disclaimer naming every surface it processes that is unsupported, inert, or routed to the other scope, so that a successful-looking sync never hides a surface that silently failed to reach its target agent.

## Context
No surface currently reports itself as skipped, unsupported, or rerouted at the end of a run — a `--local` run omits Codex subagents entirely (local `.codex/agents/` is inert, X3) with zero operator signal today. This story aggregates that reroute signal (born in `local-delivery-model`) and the guardrail warnings (`guardrails-silent-defeat-warnings`) into one per-agent disclaimer, per PRD FR18/AC7.

## Acceptance Criteria
- [ ] A `--local` run (normal and `--dry-run`) emits a per-agent disclaimer that names, at minimum, the Codex-local-subagent inert → delivered-by-global-run reroute (D9).
- [ ] The disclaimer is scoped to surfaces the run actually processes — a pure global `agup sync` run (no local surfaces touched) emits no local-subagent disclaimer entry.
- [ ] Disclaimer content is equivalent between a normal invocation and its `--dry-run` counterpart of the same run — `--dry-run` writes nothing but discloses the same surfaces.

## Orientation
- Disclaimer output is a distinct end-of-run summary, not the same mechanism as the mid-run guardrail warnings (`guardrails-silent-defeat-warnings` — override-shadow, byte-budget): guardrails warn on silent-loss risk as it's detected, the disclaimer summarizes per-agent surface disposition after the run. Confirm against PRD FR18 whether they should share one reporting path or stay separate before wiring.
- PRD AC7 verification shape: "assert disclaimer text present in both output modes of the `--local` run."
- `src/commands/sync.ts` / `src/lib/sync-local.ts` already push action strings for `--dry-run` reporting — check that shape first; the disclaimer likely extends it rather than adding a second reporting path.

## Out of scope
- The `--agent` selector's capability-gate auto-skip logic — owned by `local-delivery-model` (FR16); this story only surfaces what that gate already decided to skip.
- The guardrail warning conditions themselves (override-shadow, byte-budget thresholds) — owned by `guardrails-silent-defeat-warnings`; this story only aggregates their output into the disclaimer.
