# ADR 0011 — Codex's settings follow ADR 0009

## Status
Accepted. Extends ADR 0009 to Codex.

## Context
Codex saves to its own `config.toml`: trusted projects, plugins, marketplaces, hook state, skills, and MCP servers. agup merged source settings into that file without checking drift or enforcing must-match settings, so a looser permission or sandbox setting added there stayed unnoticed, and a changed source setting was replaced silently.

## Decision
Codex's `config.toml` follows ADR 0009 with surgical, format-preserving TOML edits. Must-match settings are `sandbox_mode`, `approval_policy`, `sandbox_workspace_write`, `approvals_reviewer`, `default_permissions`, `permissions`, and `features.network_proxy`.

Agent-only settings are kept silently rather than listed on the first sync, because Codex manages most of `config.toml` itself. `[[hooks.<Event>]]` blocks remain marker-managed as whole units until Codex hooks move to skillshare (ADR 0008). Source settings agup cannot deliver are an error, never silent.

## Alternatives considered
- **Mention every Codex agent-only setting once.** Too noisy for a file where Codex saves hundreds of lines of its own state.
- **Re-serialize `config.toml`.** Loses comments, blank lines, key order, and untouched formatting.
- **Compare `[[hooks.<Event>]]` blocks under ADR 0009 now.** Duplicates work before hooks move to skillshare.

## Consequences
- The first sync after upgrading removes extra must-match settings (such as `approvals_reviewer = "auto_review"`) with a warning.
- Non-`hooks` `[[array.of.tables]]` entries in the canonical source fail with an error instead of being skipped.
- A legacy last sync counts as no last sync for settings while still using its stored `hookBlocks` to remove dropped canonical hook blocks.
