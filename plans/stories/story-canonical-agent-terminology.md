---
slug: canonical-agent-terminology
parent: none
use_case_ref: none
type: technical
status: ready
blocked_by: []
blocks: []
related: [agup-agents-sync]
migration: none
tracker_ids: {github: 38}
---

# Canonicalize domain vocabulary on "agent"

## Goal
As a maintainer, I want one canonical term — **agent** — for a targeted CLI (Claude Code, Codex, Gemini) across code, rule frontmatter, and user-facing docs, so the ubiquitous language is consistent and matches `CONTEXT.md`.

## Context
The same concept currently has three names: code internals say **agent** (`AgentAdapter`, `$AGENTS_HOME`, `base/agents/`, `config.agents`), rule frontmatter says **provider** (`providers: [claude]`), and user-facing docs say **tool** (README, CLI help, `package.json` description). `CONTEXT.md` already fixes `agent` as canonical with `tool`/`provider` under `_Avoid_`; this story reconciles the code and docs to it. `agent` was chosen because it dominates the code and the project's own name.

## Acceptance Criteria
- [ ] Rule frontmatter field `providers:` is renamed to `agents:` — `RuleMeta` and `parseRuleMeta` in `src/lib/rule.ts`, the filter in `src/lib/sync.ts`, and their tests.
- [ ] Existing rule files carrying `providers:` keep working via a documented path — either a deprecated `providers:` alias parsed as `agents:`, or a hard rename with a migration note. Decide and record which.
- [ ] `tool` → `agent` in user-facing text: `README.md`, `src/cli.ts` help strings, `package.json` description.
- [ ] `bun run check` green.

## Orientation
- `src/lib/rule.ts` — `RuleMeta.providers` + `parseStringArrayField(yaml, "providers")`.
- `src/lib/sync.ts` — `r.meta.providers.includes(adapter.name)` rule filter.
- User-facing wording: `README.md`, `src/cli.ts` (`HELP` / `SYNC_HELP`), `package.json` `description`.
- Renaming the frontmatter field is a **breaking change** to user-authored rule files — warrants a one-line ADR under `docs/adr/` (breaking frontmatter change + the alias/migration decision).

## Out of scope
- `AgentAdapter`, `$AGENTS_HOME`, `base/agents/`, `config.agents` — already `agent`; no change.
- The `CONTEXT.md` glossary — already updated.
