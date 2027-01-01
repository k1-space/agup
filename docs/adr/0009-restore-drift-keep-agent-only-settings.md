# ADR 0009 — Restore drift, keep agent-only settings

## Status
Accepted. Applies to Claude first. Replaces the "owned settings" in ADR 0007; its path replacement still holds.

## Context
Agents write to their own settings files: Claude Code's `/effort` saves the choice in `~/.claude/settings.json`. agup replaced that whole file, so it deleted such settings and undid every other edit without saying so. A sandbox switched off by hand was never noticed.

## Decision
agup remembers a hash of each setting it wrote in the last sync, and compares the source, the Agent's file and that last sync. Source settings that drifted are restored, with a warning. Agent-only settings are kept. Must-match settings, today `permissions` and `sandbox`, always equal the source, so anything extra in them is removed.

## Alternatives considered
- **Keep replacing the whole file.** Deletes what the Agent saves.
- **Only merge in the source settings.** A permission added by hand would stay unnoticed.
- **Stop on drift, as skillshare does for its hooks.** One setting saved by an Agent would block the whole sync.

## Consequences
- Apart from must-match settings, an Agent's file can hold more than the source. agup mentions each agent-only setting once.
- To keep a hand-made change to a source setting, put it in the source.
- The first sync after the upgrade has no last sync to compare with, so every source setting that differs is restored with a warning.
