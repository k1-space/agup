---
slug: guardrails-silent-defeat-warnings
parent: agup-v0-3-agent-surface-parity
use_case_ref: "step 5"
type: technical
status: ready
blocked_by: []
blocks: []
related: [disclaimer-output]
migration: none
tracker_ids: {github: 46}
---

# Warn on Codex override-shadow and byte-budget truncation

## Goal
As the operator maintaining one canonical agent-config source, I want `agup sync` to warn on a shadowing Codex `AGENTS.override.md` and a near-truncation Codex `AGENTS.md`, so that I catch Codex's silent content-loss conditions before an agent runs on stale or truncated instructions with no signal anything broke.

## Context
Codex applies two failure modes silently: an `AGENTS.override.md` at the Codex home (`$CODEX_HOME`, default `~/.codex`) fully replaces — not merges — the symlinked `AGENTS.md` agup manages; and Codex truncates any single composed `AGENTS.md` (global or nested) past a 32768 B per-file budget with zero signal. Both are v0.3 warn-only guardrails inside `agup sync` — sync still writes its output; it only needs to surface these before they're discovered as a broken agent.

## Acceptance Criteria
- [ ] `agup sync` warns when `AGENTS.override.md` exists at the Codex home, and the warning names `CODEX_HOME` relocation as the way to check an alternate home.
- [ ] `agup sync` warns when a composed Codex `AGENTS.md` (global or nested) is ≥ 29491 B (90% of the 32768 B budget); below that size, no such warning appears.
- [ ] Neither warning blocks the run — sync still completes and writes its normal output.

## Orientation
- The override precedence (full replace, not merge) and the 32768 B per-file budget come from live verification against the installed Codex build, not from Codex's own docs — re-confirm against the current build if either figure looks off.
- Both guardrails only surface the condition; neither auto-fixes it — the byte-budget guardrail does not auto-split an oversized file, and the override-shadow guardrail does not reconcile or merge the override.

## Out of scope
- Auto-splitting an oversized Codex `AGENTS.md` into nested scope, or auto-removing/merging an `AGENTS.override.md` — both stay warn-only for v0.3.
