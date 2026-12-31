# Phase 6 — Smoke test + docs

## Persona

Wear the `agup-implementer` hat (`.claude/agents/agup-implementer.md`) for writing code + tests. Self-review with `agup-reviewer` (`.claude/agents/agup-reviewer.md`). Address comments with `agup-fixer` (`.claude/agents/agup-fixer.md`). End of phase = one PR, `bun run check` green.

## Goal

End-to-end verification on this machine + at least one team repo. Write user-facing docs.

## Steps

1. **Global sync smoke.** On this machine:
   - Backup `~/.claude/CLAUDE.md` (agup will do this too, but keep an independent copy).
   - `agup sync --dry-run` — review planned actions.
   - `agup sync` — apply.
   - Open a fresh Claude Code session; `/memory` lists `~/.claude/CLAUDE.md` with imports resolved; rules under `~/.claude/rules/` show agup-created symlinks.
   - Re-run `agup sync`: zero changes.
2. **Per-project overlay smoke.** In `~/workspace/heyflow/monorepo`:
   - Confirm `git status` is clean beforehand.
   - `agup overlay --dry-run`.
   - `agup overlay`.
   - `git status --porcelain` shows no tracked changes; `CLAUDE.local.md` + `.claude/settings.local.json` exist and are listed in `.git/info/exclude`.
   - Claude Code `/memory` shows both `CLAUDE.md` (team) and `CLAUDE.local.md` (agup) loaded.
3. **Canonical edit propagation.** Edit `~/.config/agents/overrides/claude.md` → add a marker line → `agup sync`. Verify `~/.claude/CLAUDE.md` imports pick it up (via symlink chain).
4. **Clean.** `agup clean` then `agup clean --global`. Repo back to pristine; `~/.claude/CLAUDE.md` either gone or restored from the backup recorded in `~/.local/state/agup/backups/`.
5. **README.** Update `~/workspace/lab/agup/README.md` with copy-pasteable examples for each command; quick-start section for a fresh machine: `mise install && bun install && bun run build && agup sync`.

## Acceptance

- `agup sync` on an empty `~/.claude/` populates correctly, idempotent on re-run.
- `agup overlay` on a team repo leaves `git status` clean for tracked files; overlay files present and ignored.
- `agup clean` reverses both operations; no `# agup:` files remain.
- Hand-edited (non-sentinel) files at agup-managed paths survive `clean`.
- README documents all three commands with examples.

## Notes

- Confirm Claude Code picks up `CLAUDE.local.md` (not `CLAUDE.md.local` or other variant) against current docs.
- `~/.local/state/agup/managed-files.json` exists after `sync` and contains every file touched.
