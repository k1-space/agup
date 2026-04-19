# Phase 7 — Smoke test + docs

## Goal

End-to-end verification of `agup` on one personal project and one team project, plus user-facing usage docs in the README.

## Steps

1. Smoke test `init` mode: create a throwaway repo, run `agup init --name smoke-test`, verify all generated files, commit, delete.
2. Smoke test `overlay` mode: in `~/workspace/heyflow/monorepo`:
   - Confirm `git status` is clean before running.
   - `agup overlay --name heyflow-monorepo --dry-run` — review output.
   - `agup overlay --name heyflow-monorepo` — apply for real.
   - Verify `git status` still shows no tracked-file changes.
   - Verify `CLAUDE.local.md` + `.claude/settings.local.json` exist and are ignored.
   - Open Claude Code in the repo; confirm it picks up the overlay (check `/memory`).
3. Smoke test `sync`: edit `~/.config/agents/overrides/claude.md`, run `agup sync`, verify `CLAUDE.local.md` updated in the monorepo.
4. Smoke test `clean`: `agup clean --name heyflow-monorepo --dry-run` then real; verify repo is back to pristine.
5. Update `~/.config/agents/README.md`: usage examples, per-mode one-paragraph explanations, how to add a per-project override, how to bootstrap a new machine.
6. Tag release `v0.1.0` on `~/.config/agents/~/workspace/lab/agup/` (git tag inside the CLI's own dir if versioned independently, else a commit message tag).

## Acceptance

- `init` mode: throwaway repo gets all expected files; sentinels correct; `readlink` on symlinks resolves to `~/.config/agents/...`.
- `overlay` mode: monorepo `git status --porcelain` lists zero tracked changes, only untracked `.local.*` files which are in `.git/info/exclude`.
- Claude Code in the monorepo reports via `/memory` that `CLAUDE.md` (team) + `CLAUDE.local.md` (personal overlay) are both loaded.
- `sync` after canonical edit: `grep -c "<new content>" CLAUDE.local.md` > 0.
- `clean` leaves no `# agup:` files and no residual lines in `.git/info/exclude`.
- `~/.config/agents/README.md` documents all four modes with copy-pasteable examples.

## Notes

- If Claude Code doesn't pick up `CLAUDE.local.md` automatically, verify the filename is correct per docs (could be `CLAUDE.local.md` or `CLAUDE.md.local` depending on version).
- Keep the smoke-test throwaway repo out of `~/workspace/` to avoid polluting real project discovery.
