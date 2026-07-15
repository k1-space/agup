# ADR 0003 — Canonical subagent terminology

## Status
Accepted

## Context
ADR 0002 fixed `agent` to mean a targeted CLI (Claude Code, Codex, Gemini). agup also syncs a second kind of artifact: a spawn-able role definition an agent loads to delegate work to a scoped sub-process. This artifact has no canonical name or source location yet — the codebase has never named it, and there is no source directory for it. Reusing `agent` would collide with the meaning ADR 0002 already fixed; leaving it unnamed forces the delivery slices that follow to overload a settled term.

## Decision
`subagent` is the single canonical term for the synced, spawn-able role artifact, distinct from `agent` (the target CLI).

The canonical source directory for subagent files is `base/subagents/`, a sibling of `base/rules/` under `$AGENTS_HOME`. Like every other path under the canonical source, agup only ever reads it.

User-facing text (`README.md`, CLI help, glossary) uses `subagent` for the concept, never `sub-agent`, `agent` (the CLI sense), or `role`.

## Consequences
- `CONTEXT.md` carries a `Subagent` glossary entry cross-referencing `Agent` so the two read as distinct concepts.
- `README.md`'s canonical-source-layout listing documents `base/subagents/` as the source dir for subagent files.
- The three delivery slices (`subagent-claude-local`, `subagent-codex-toml-global`, `subagent-gemini-strict-local`) build against this name and path instead of coining their own.
- A subagent is a source artifact distinct from a rule; how it materializes per agent is each adapter's choice, decided by those slices — not fixed here.
