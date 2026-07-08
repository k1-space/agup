---
slug: instruction-reference-switch
parent: agup-v0-3-agent-surface-parity
use_case_ref: "step 2"
type: technical
status: ready
blocked_by: []
blocks: []
related: []
migration: none
tracker_ids: {github: 51}
---

# Optionally switch Gemini/Claude instruction loading to reference

## Goal
As the operator maintaining one canonical agent-config source for Claude, Codex, and Gemini, I want to decide — and where justified, switch — each eligible adapter's global rule-loading strategy from inline to reference, so that a tool's main structure file stops duplicating full rule bodies once that tool can actually resolve the `@path` it would need instead.

## Context
This slice is **OPTIONAL** — the v0.3 Definition of Done does not require it (PRD Open Questions, FR7). `src/lib/adapter.ts`'s `loadingStrategy` field controls how `composeInstructions` (`src/lib/compose.ts:33-59`) emits each adapter's canonical rules into its global main structure file: `"reference"` emits `@absolutePath` per rule, `"inline"` pastes the full rule body. Claude is already `"reference"`; Codex and Gemini are both `"inline"` today — but the "inline only" premise behind Gemini's setting is stale (Gemini now resolves `@import`), while Codex genuinely resolves none and must stay `"inline"`.

## Acceptance Criteria
- [ ] A one-line decision — switch to `reference` or keep `inline` — is recorded for Codex and for Gemini, each citing whether that tool resolves `@import`.
- [ ] `CODEX_ADAPTER.loadingStrategy` (`src/lib/adapter.ts`) is `"inline"` regardless of the decision above — Codex resolves no `@import` and cannot be switched.
- [ ] `GEMINI_ADAPTER.loadingStrategy` (`src/lib/adapter.ts`) and `tests/lib/adapters-registry.test.ts`'s assertion on it match the recorded Gemini decision exactly — both say `"reference"`, or both stay `"inline"`.

## Orientation
- `loadingStrategy` only governs canonical **rules** emitted by `composeInstructions` — the `base`/extension instructions text is always pasted inline regardless of strategy (`src/lib/compose.ts:42-47` vs. `:50-56`).
- This field drives the **global** compose→cache→symlink pipeline (`src/lib/sync.ts:61-93`, the main structure file auto-injected to the main agent) — it is unrelated to the local rules carriers `sync-local.ts` writes for subagent read-scope (O5).
- `tests/lib/compose.test.ts` already exercises both the `"reference"` and `"inline"` branches directly (parametrized by strategy string, not by adapter), so switching Gemini's value needs no new compose-level test — only the adapter-level assertion in `tests/lib/adapters-registry.test.ts:50`.

## Out of scope
- Claude's strategy — already `"reference"`, unchanged by this slice.
- Codex `@import` support — Codex resolves none (D3); its `"inline"` setting is not up for debate here.
- Local rules delivery (`sync-local.ts`, O5) — a separate mechanism, not affected by `loadingStrategy`.
