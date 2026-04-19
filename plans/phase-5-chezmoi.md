# Phase 5 — chezmoi + `$AGENTS_HOME`

## Persona

Wear the `agup-implementer` hat (`.claude/agents/agup-implementer.md`) for writing code + tests. Self-review with `agup-reviewer` (`.claude/agents/agup-reviewer.md`). Address comments with `agup-fixer` (`.claude/agents/agup-fixer.md`). End of phase = one PR, `bun run check` green.

## Goal

`~/.config/agents/` is version-controlled by chezmoi and syncs across machines. `agup` resolves the canonical source path via `$AGENTS_HOME` env → `--home` flag → default `~/.config/agents/`.

## Steps

1. `chezmoi add ~/.config/agents` (or equivalent move into chezmoi source). The tree appears as `$CHEZMOI_SOURCE_DIR/dot_config/agents/`.
2. `~/.config/agents/` has no local `.git/` — chezmoi is the version-control layer.
3. For per-project files containing absolute paths (e.g., a settings override referencing `~/workspace/heyflow/monorepo`): rewrite as chezmoi template `{{ .chezmoi.homeDir }}/workspace/...` and rename to `*.tmpl`.
4. Implement path resolution in the CLI:
   - Check `$AGENTS_HOME` env var.
   - Fall back to `--home <path>` flag.
   - Default to `~/.config/agents/`.
5. Document in `~/.config/agents/README.md`: bootstrap sequence on a new machine is `chezmoi init <source> && chezmoi apply && agup sync --global`.

## Acceptance

- `AGENTS_HOME=/tmp/fake agup sync --dry-run` reads from `/tmp/fake` instead of default.
- `chezmoi status` on a machine with `~/.config/agents/` managed: no diffs after `chezmoi apply`.
- `chezmoi diff` on a machine with a different `$HOME` shows templated paths resolving correctly.
- Edits to `~/.config/agents/` via chezmoi propagate to the other machine on `chezmoi apply`.

## Notes

- Don't put sensitive settings in `~/.config/agents/` unless encrypted via chezmoi's secret manager (age / gpg / pass / bitwarden).
- Skills remain outside this tree — skillshare continues to own them.
