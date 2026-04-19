# agup

Materialize tool-specific AI-agent-instruction files in each repo, sourced from a canonical tree at `~/.config/agents/`.

Bun + TypeScript CLI. v1 targets Claude Code; Codex and Gemini CLI follow.

## Status

Planning only. Implementation is broken into 6 phases, see [PLAN.md](PLAN.md) and `plans/phase-*.md`. An implementer agent picks up one phase at a time.

## Installation (after build)

```sh
bun install
bun run build
ln -s $(pwd)/bin/agup ~/.local/bin/agup
```

## Commands (planned)

```sh
agup init              # scaffold a fresh personal repo
agup overlay           # add personal layer to a team repo
agup sync              # re-apply overlays after canonical source changed
agup clean             # remove everything agup placed in the repo
```

## Paths

- Canonical source: `~/.config/agents/` (override with `$AGENTS_HOME` or `--home`).
- Installed binary: `~/.local/bin/agup`.
- Per-project state: `~/.local/state/agup/`.
- CLI source: this repo.
