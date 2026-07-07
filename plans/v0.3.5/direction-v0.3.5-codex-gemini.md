---
date: 2026-07-07
status: scope re-cut — Codex + Gemini parity split out of v0.3
relates: 8de8376b94da-prd-v0-3-agent-surface-parity.md
---

# v0.3.5 — Codex + Gemini agent-surface parity

## Scope

Extend agup's agent-surface sync (subagents, settings, guardrails, local carriers) to **Codex + Gemini**. This is the multi-client body of the existing parity PRD, split off so v0.3 can ship Claude-only first.

## Provenance

The parity PRD (`8de8376b94da-prd-v0-3-agent-surface-parity.md`) and its research were written multi-client (Claude/Codex/Gemini). This track owns the **Codex + Gemini** portions:
- O1 subagent sync — Codex TOML transform, Gemini strict reduced-schema transform.
- O3 guardrails — Codex 32 KiB byte-budget, `AGENTS.override.md` shadow.
- O4 settings parity — Gemini `settings.json`, Codex `config.toml`.
- O5 local carriers — Codex `AGENTS.md`, Gemini `GEMINI.md`/`.gemini/agents/`.

## Carried research (unchanged, still valid)

- `021eb422b5fd-verification-report.md` — live verdicts (codex 0.142.5 / Gemini 0.46.0).
- `4a0a9caf1c79-research-agup-v0-3-realign.md` + `-addendum-restored.md`.
- `1836e78bf8a3-research-agent-loading-scopes.md` + `article-agent-loading-scopes.md`.
- `7ef660000717-prd-v0-3-direction.md`, `7ef660000717-plan-verify-agent-surfaces.md`.

## Open

- The PRD is still written as one multi-client doc — physically split Claude-local (→ v0.3) from Codex/Gemini (here) when this track is picked up, or keep it as shared reference?
- Claude global subagent sync placement (see v0.3 open q) — if it lands in v0.3, drop its FR2 from here.
- Ordering: v0.3.5 label sits below v0.4 numerically but this is a bucket, not a strict sequence — confirm ship order (Claude local → ? sandbox ? Codex/Gemini).
