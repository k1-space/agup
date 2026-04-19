# Phase 5 — `sync` and `clean`

## Goal

Two maintenance commands: `sync` re-applies overlays after canonical source changes, `clean` removes everything `agup` placed in a repo.

## Steps

### sync

1. `agup sync` with no args: iterate all known projects (those with `.git/info/agup-project-slug` in `~/workspace` tree — configurable via `AGUP_PROJECT_ROOTS`).
2. `agup sync --name <slug>`: re-apply for a single named project.
3. For each project, re-run its original mode (`new` or `overlay`) logic idempotently. Replace stale symlinks. Regenerate copied files if sentinel-tagged (preserves hand-edited non-tagged files).
4. Report counts: touched N, skipped N, errored N.

### clean

1. `agup clean [--name <slug>]` runs in cwd unless `--name` given.
2. For each known generated path, read first line; if it matches `# agup: <slug>`, remove.
3. Remove `.git/info/agup-project-slug`.
4. Strip `agup`-added lines from `.git/info/exclude` (match by a distinctive header comment that overlay writes).
5. `--dry-run` prints actions.

## Acceptance

- After `agup overlay`, editing `~/.config/agents/overrides/claude.md`, then `agup sync`: the repo's `CLAUDE.local.md` reflects the new content.
- `agup sync` with untagged files at target paths: skip them (don't clobber user edits).
- `agup clean` on a repo leaves no `# agup: <slug>` files behind; `.git/info/exclude` no longer contains the agup block.
- Clean is safe on untagged files — they survive.
- Running sync on a repo where the slug is unknown: no-op + warning.

## Notes

- Discovery for bulk sync: `find $AGUP_PROJECT_ROOTS -type d -name info -path '*/.git/info' | xargs grep -l agup-project-slug` (cached to `~/.config/agents/projects/known.txt`).
- The exclude block should use delimited markers like `# agup begin <slug>` / `# agup end <slug>` for safe removal.
