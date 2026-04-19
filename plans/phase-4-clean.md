# Phase 4 — `agup clean`

## Goal

Remove everything `agup` placed — either globally (reverse of `sync`) or in a specific team repo (reverse of `overlay`). Only touches files tagged with the `# agup:` sentinel; hand-edited files survive.

## Scope

- `agup clean --global` — reverses the global sync: removes wrapper files + symlinks agup created in `~/.claude/`, `~/.codex/`, `~/.gemini/`; restores backed-up settings.json from `~/.local/state/agup/backups/`.
- `agup clean` (in a repo) — reverses the overlay: deletes `CLAUDE.local.md`, `.claude/settings.local.json`, etc.; strips the delimited block from `.git/info/exclude`; removes `.git/info/agup-project-slug`.
- `agup clean --name <slug>` — same as above but targets a specific registered project without requiring cwd.

## Steps

1. Load manifest `~/.local/state/agup/managed-files.json` (created by `sync` / `overlay`).
2. For each tracked path, read first line and verify `# agup: <expected-sentinel>`. If mismatch → skip + warn.
3. Delete tagged files; remove symlinks; restore `settings.json` backup where one exists.
4. For per-repo clean: strip the delimited `# agup begin <slug>` … `# agup end <slug>` block from `.git/info/exclude`. Leave the rest of the file untouched.
5. Remove manifest entries for the cleaned scope.

## Flags

- `--global` — operate on global tool configs.
- `--name <slug>` — operate on a registered project.
- `--dry-run` — print actions, write nothing.
- `--force` — delete files even without sentinel (dangerous; require confirmation).

## Acceptance

- After `agup sync` + `agup clean --global`: `~/.claude/CLAUDE.md` gone (or restored from backup if one existed); any agup-created symlinks in `~/.claude/rules/` and `~/.claude/hooks/` removed.
- After `agup overlay` in a repo + `agup clean`: no `# agup:` files remain; `.git/info/exclude` no longer has the agup block; `.git/info/agup-project-slug` gone.
- Hand-edited files (without sentinel) are never deleted.
- `--dry-run` never writes.
- Manifest `~/.local/state/agup/managed-files.json` updated.

## Notes

- Backups in `~/.local/state/agup/backups/<timestamp>/` survive `clean`; user can restore manually if needed.
- Symlinks count as "tagged" if the target file they point at carries the sentinel; agup knows because they're in the manifest.
