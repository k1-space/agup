# agup sync --local — per-project rule injection

**Status:** parked / not started
**Motivation:** Claude Code's user-level path-scoped rules (`~/.claude/rules/` with `path:` frontmatter) are broken. Local project-level rules work. This feature copies rules from `$AGENTS_HOME` into each project repo so Claude Code picks them up lazily.

## Problem

`@/absolute/path` imports in the global composed CLAUDE.md load all rules always — no path-scoping. The user-level `~/.claude/rules/` lazy-loading mechanism has an unfixed bug in Claude Code. Gemini and Codex have no equivalent.

## Proposed solution

```
agup sync --local
```

Run from inside a project repo. Copies rule files from:
- `$AGENTS_HOME/base/rules/*.md`
- `$AGENTS_HOME/claude/rules/*.md`

Into `.claude/rules/` with an `agup-` prefix:
- `agup-base-coding.md`
- `agup-claude-style.md`

Adds `agup-*` pattern to `.git/info/exclude` (not `.gitignore` — no repo pollution).
Reports `N rules synced`.

## Design decisions

- Source rule files own their `path:` frontmatter. Agup copies as-is.
- No frontmatter → rule loads globally within project (acceptable fallback).
- Prefix encodes origin: `agup-base-*` vs `agup-claude-*` — no ambiguity.
- Idempotent: re-running overwrites with same content → 0 changed.
- Same verb, scoped flag: `agup sync` (global) vs `agup sync --local` (project).

## Scope

- Claude Code only — local rules work there.
- Gemini: no path-scoped mechanism; global composed file remains the only lever.
- Codex: `AGENTS.md` supports `@import` but no path-scoped loading — deferred.

## Open questions

- Should `agup sync` (global) automatically re-sync all known local project dirs?
  Track synced dirs in state (`~/.local/state/agup/local-projects.json`)?
- Shell hook / zsh `chpwd` integration to auto-run on `cd`?
- What if a project already has `.claude/rules/` files with the same stem?
  Conflict strategy: agup-prefix avoids most collisions; still possible if project uses same prefix.

## Not a blocker for v0.2

v0.2 ships the global compose+symlink pipeline. This is a v0.3+ enhancement.
