---
slug: subagent-vocabulary-canonical-dir
parent: agup-v0-3-agent-surface-parity
use_case_ref: "step 1"
type: technical
status: ready
blocked_by: []
blocks: [subagent-claude-local, subagent-codex-toml-global, subagent-gemini-strict-local]
related: [canonical-agent-terminology]
migration: none
tracker_ids: {github: 42}
---

# Adopt "subagent" as canonical vocabulary and source dir

## Goal
As the operator maintaining one canonical agent-config source for Claude, Codex, and Gemini, I want a distinct canonical term and source directory for the synced spawn-able artifact — separate from "agent" (the target CLI) — so that the three subagent-delivery slices that follow have an unambiguous name and location to build against, instead of overloading a term ADR 0002 already fixed to mean something else.

## Context
ADR 0002 fixed "agent" to mean a targeted CLI (Claude Code, Codex, Gemini). The synced, spawn-able role artifact has no canonical name or source location yet — `grep -rni subagent src/` returns 0 hits, and `base/subagents/` doesn't exist. `CONTEXT.md`'s glossary and `README.md`'s canonical-source-layout table are the two places this vocabulary is recorded today.

## Acceptance Criteria
- [ ] `docs/adr/0003-*.md` records "subagent" as the canonical term for the synced spawn-able artifact, distinct from ADR 0002's "agent" (target CLI).
- [ ] `CONTEXT.md` gains a "Subagent" glossary entry that cross-references "Agent" so the two terms read as distinct concepts, not synonyms.
- [ ] `base/subagents/` is documented as the canonical source dir for subagent files — added to `README.md`'s canonical-source-layout listing alongside `base/rules/`.

## Orientation
- `docs/adr/0002-canonical-agent-terminology.md` is the template for structure (Status / Context / Decision / Consequences).
- `CONTEXT.md` glossary entries follow a fixed shape: **Term** definition + `_Avoid_:` line of rejected synonyms — match it.
- `README.md:75-92` is the existing canonical-source-layout block this story extends.
- This story only names the term and dir; it does not implement any transform or materialize any file into `base/subagents/` — that's `subagent-claude-local`, `subagent-codex-toml-global`, `subagent-gemini-strict-local`.
- `$AGENTS_HOME` (default `~/.config/agents`) is not checked into this repo — "canonical dir" here means documenting the path convention, not creating a physical directory in the repo tree.

## Out of scope
- Re-deciding "agent" = target CLI — already settled by ADR 0002 / `story-canonical-agent-terminology` (GH #38).
- Any subagent transform, adapter change, or test fixture — those land with the three blocked slices.
