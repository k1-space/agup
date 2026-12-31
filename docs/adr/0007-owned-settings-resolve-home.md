# ADR 0007 — Owned settings resolve machine paths at sync

## Status
Accepted

## Context
Owned settings files (Claude's and Gemini's `settings.json`) were written byte-for-byte from the canonical source. Some values must be absolute paths on the machine being configured, such as cache locations in `env`. Claude Code passes `env` values through literally: a probed `"$HOME/x"` reached commands as the text `$HOME/x`. So a portable canonical source can only express "the home folder" or "the cache folder" if the writer resolves them.

The same files also carry `$VAR` values the tool resolves itself at runtime, per session. `sandbox.filesystem.allowWrite: ["$TMPDIR"]` is one. Resolving every variable at sync would freeze those to the shell that ran `agup sync`, and could copy secrets from that shell into the file.

## Decision
When writing an owned settings file, agup replaces two machine paths in every string value, in both `$NAME` and `${NAME}` forms:

| Reference | Resolves to |
|---|---|
| `$HOME` | the home folder the file is written for: the sync's `homeDir`, which is the `--out` root when given |
| `$XDG_CACHE_HOME` | `XDG_CACHE_HOME` from the sync's environment when set, non-empty and absolute; otherwise `<home>/.cache`, the XDG spec's default and its rule for invalid values. A redirected (`--out`) run always uses `<out>/.cache`, so it never points at the real cache |

Matching is per token: `$HOMEDIR` and `$HOME_X` are left alone. Every other `$VAR` passes through unchanged. Keys are not rewritten. The environment is read once, at the CLI boundary; the writer receives resolved values.

Only these two because each has a defined value for the tree being written. `XDG_CACHE_HOME` may be unset where sync runs, but its fallback makes the result defined anyway.

## Consequences
- Canonical settings stay machine-independent: `"GOPATH": "$XDG_CACHE_HOME/agents/go"` works on macOS and Linux, and follows a relocated cache.
- Owned settings are no longer byte-identical to their source; they are identical apart from resolved machine paths.
- Adding another variable requires a new decision, including its fallback.
- Merged targets (Codex `config.toml`, Antigravity `settings.json`) are unchanged by this ADR.
