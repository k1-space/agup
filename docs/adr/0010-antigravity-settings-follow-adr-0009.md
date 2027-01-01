# ADR 0010 — Antigravity's settings follow ADR 0009

## Status
Accepted. Extends ADR 0009 to Antigravity. Supersedes the last consequence of ADR 0007 for Antigravity.

## Context
Antigravity saves to its own `settings.json`: trusted workspaces, permissions allowed at a prompt, and everything set in `/config`. agup merged the source into that file, so a permission added there stayed unnoticed, and a source setting that had changed was replaced without saying so.

## Decision
Antigravity's settings follow ADR 0009. A setting must match the source if a wrong value lets the Agent do something it should not. For Antigravity these are `permissions`, `enableTerminalSandbox`, `toolPermission`, `agentMode`, `allowNonWorkspaceAccess` and `sandboxProxy`.

A settings file agup never wrote is brought in line without `--force`. Skipping it would leave a machine where Antigravity ran first without permissions or a sandbox.

`$HOME` and `$XDG_CACHE_HOME` in the source are replaced as ADR 0007 describes.

## Alternatives considered
- **Make `trustedWorkspaces` a must-match setting.** Antigravity manages that list itself, so every sync would remove the workspaces trusted since the last one.
- **Require `--force` for a file agup never wrote, as for Claude.** The limits would be missing until someone noticed the warning.

## Consequences
- A looser mode saved in Antigravity's `/config` is undone at the next sync, unless it is in the source.
- Settings equal to Antigravity's default must stay out of the source. Antigravity removes them from its file at startup, so every sync would restore them with a warning.
