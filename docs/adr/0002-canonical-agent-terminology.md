# ADR 0002 — Canonical agent terminology

## Status
Accepted

## Context
agup targets several AI coding CLIs (Claude Code, Codex, Gemini). The vocabulary for "a targeted CLI" drifted across the codebase: internals said `agent`, rule frontmatter said `providers:`, and user-facing docs said `tool`. Three words for one concept obscures the domain and makes rules and docs harder to reason about.

## Decision
`agent` is the single canonical term for a targeted CLI.

The rule frontmatter field `providers:` is renamed to `agents:`. This is a breaking rename of the canonical vocabulary. To avoid breaking existing rule files, `providers:` remains a deprecated alias: `agents:` is canonical and wins; when `agents:` is absent, agup falls back to reading `providers:`.

User-facing text (`README.md`, CLI help, `package.json` description) uses `agent` for the concept, never `tool`.

## Consequences
- `RuleMeta` exposes `agents: string[]`; `parseRuleMeta` resolves `agents:` first, then `providers:`.
- Rule filters in `sync` and `sync-local` read `meta.agents`.
- Existing rule files carrying `providers:` keep filtering correctly with no edit.
- `providers:` is deprecated; new rules should use `agents:`. A future major version may drop the alias.
