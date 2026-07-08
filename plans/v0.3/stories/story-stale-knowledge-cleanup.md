---
slug: stale-knowledge-cleanup
parent: agup-v0-3-agent-surface-parity
use_case_ref: "cross-cutting"
type: technical
status: ready
blocked_by: []
blocks: []
related: []
migration: none
tracker_ids: {github: 52}
---

# Retire drifted premises across repo comments and docs

## Goal
As the operator maintaining one canonical agent-config source for Claude, Codex, and Gemini, I want the repo's comments and docs corrected wherever they still assert a premise this cycle's verification has overturned, so that the next reader trusts what the repo says instead of inheriting disproven reasoning.

## Context
Three v0.2-era premises have drifted against 2026-07 verified behavior: settings framed as Claude-only (dead — D4, Codex `config.toml` and Gemini `settings.json` are now safely co-managed), `sync --local`'s rationale framed as a workaround for "broken" Claude path-scoping (D6: path-scoping is absent on every tool; the real justification is subagent read-scope), and Gemini subagent frontmatter framed as accepting name and description only (G1: Gemini enforces a strict, larger allowlist). `README.md:57` still asserts the settings premise live; the other two survive only in `plans/archived/`.

## Acceptance Criteria
- [ ] No repo comment or doc outside `plans/archived/` states or implies settings management is Claude-only; the settings surface is described as covering Claude, Codex, and Gemini, citing D4.
- [ ] No repo comment or doc outside `plans/archived/` frames Claude path-scoping as "broken" as the reason `sync --local` exists; wherever the local-delivery rationale is stated, it cites subagent read-scope (D6), not path-scoping.
- [ ] No repo comment or doc outside `plans/archived/` states or implies Gemini subagent frontmatter accepts only `name` and `description`; wherever Gemini's subagent schema is described, it cites the strict reduced allowlist (G1).

## Orientation
- `README.md:57` ("For Claude only, `~/.claude/settings.json` is deep-merged...") is the settings premise's only confirmed live location.
- The path-scoping-broken justification and the Gemini name+description-only claim are not present anywhere live (non-archived) as of this writing — both survive only in `plans/archived/` (`plans/archived/v0.2/local-rules-sync.md`, `plans/archived/story-agup-agents-sync.md`). Their ACs are a grep-sweep guard against regression, not a known correction — re-verify before assuming there's nothing to touch, since a later v0.3 slice could reintroduce either phrase into a live doc.
- `src/lib/adapter.ts` and `src/lib/rule.ts` carry no comments referencing any of the three premises as of this writing — nothing to strip in source comments yet.

## Out of scope
- Editing anything under `plans/archived/` — frozen historical record; the epic already resolves story #31 (GH #31) as closed-or-re-pointed, not amended.
- The external-vault note correction (`26-04-17-...`, `bypassPermissions` claim) — lives outside this repo in the operator's Obsidian vault; a manual follow-up, tracked but not gated by an AC here.
- Documenting features not yet shipped (local subagent delivery, disclaimer output) — this slice retires premises the repo currently gets wrong, not adds coverage for what's new.
