# ADR 0007 — Owned settings resolve `$HOME` at sync

## Status
Accepted

## Context
Owned settings files (Claude's and Gemini's `settings.json`) were written byte-for-byte from the canonical source. Some values must be absolute paths on the machine being configured, such as cache locations in `env`. Claude Code passes `env` values through literally: a probed `"$HOME/x"` reached commands as the text `$HOME/x`. So a portable canonical source can only express "the home folder" if the writer resolves it.

The same files also carry `$VAR` values the tool resolves itself at runtime, per session. `sandbox.filesystem.allowWrite: ["$TMPDIR"]` is one. Resolving every variable at sync would freeze those to the shell that ran `agup sync`, and could copy secrets from that shell into the file.

## Decision
When writing an owned settings file, agup replaces `$HOME` and `${HOME}` in every string value with the home folder the file is written for: the sync's `homeDir`, which is the `--out` root when given. Matching is per token: `$HOMEDIR` and `$HOME_X` are left alone. Every other `$VAR` passes through unchanged. Keys are not rewritten.

`$HOME` is the only variable because it is the one value that is fixed per machine and safe to write into a file.

## Consequences
- Canonical settings stay machine-independent: `"GOPATH": "$HOME/.cache/agents/go"` works on macOS and Linux.
- Owned settings are no longer byte-identical to their source; they are identical apart from resolved `$HOME`.
- Adding another variable to the list requires a new decision.
- Merged targets (Codex `config.toml`, Antigravity `settings.json`) are unchanged by this ADR.
