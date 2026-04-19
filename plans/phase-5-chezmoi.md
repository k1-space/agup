# Phase 6 — chezmoi integration

## Goal

`~/.config/agents/` becomes part of chezmoi's managed source so it syncs across machines. Per-project overlays under `~/.config/agents/projects/<slug>/` may contain absolute paths — those use chezmoi templates.

## Steps

1. `chezmoi add ~/.config/agents` (or equivalent: move `~/.config/agents` into chezmoi source, leave symlink). Verify chezmoi's `$CHEZMOI_SOURCE_DIR/dot_llm/` reflects the tree.
2. `~/.config/agents/.gitignore` excludes `~/workspace/lab/agup/node_modules/`, `~/workspace/lab/agup/dist/`, `tmp/`.
3. For per-project files containing absolute paths (e.g., a settings file that references `~/workspace/heyflow/monorepo`): rewrite as chezmoi template `{{ .chezmoi.homeDir }}/workspace/...` and rename to `*.tmpl`.
4. Document in `~/.config/agents/README.md`: how a new machine bootstraps via `chezmoi init <source> && chezmoi apply && agup sync`.
5. Verify: on a second machine (or a `chezmoi dry-run`), the tree materializes correctly with local paths resolved.

## Acceptance

- `chezmoi status ~/.config/agents` shows no diffs after sync.
- `chezmoi diff` on a machine with different `$HOME` shows templated paths resolved correctly.
- Edits to `~/.config/agents/` via chezmoi propagate to the other machine after `chezmoi apply`.
- `~/workspace/lab/agup/node_modules/` is not tracked by chezmoi.

## Notes

- Chezmoi stores personal secrets out of band; don't put anything sensitive in `~/.config/agents/` unless encrypted via chezmoi's secret manager.
- `~/.config/agents/.git` vs chezmoi's own repo: they're orthogonal. `~/.config/agents/.git` is optional — chezmoi's source repo is the primary version-control layer. If you keep both, decide which one is canonical for commits and which is derived.
