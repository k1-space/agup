# ADR 0009 — Keep what an Agent saves, restore the limits

## Status
Accepted. Applies to Claude first. Replaces the "owned settings" in ADR 0007; its path replacement still holds.

## Context
Agents write to their own settings files: Claude Code's `/effort` saves the choice in `~/.claude/settings.json`. agup replaced that whole file, so it deleted such settings and undid every other edit without saying so. A sandbox switched off by hand was never noticed.

## Decision
agup records a hash of each setting it writes, and compares source, live file and record on the next sync. Settings it does not manage are kept. Settings it does manage are restored, with a warning. The limits (`permissions` and `sandbox`) always end up exactly as the source has them.

## Alternatives considered
- **Keep replacing the whole file.** Deletes what the Agent saves.
- **Only merge in the source's settings.** A permission added by hand would stay unnoticed.
- **Stop on an outside change, as skillshare does for its hooks.** One setting saved by an Agent would block the whole sync.

## Consequences
- Outside the limits, a live file can hold more than the source. agup mentions each such setting once.
- To keep a hand-made change to a managed setting, put it in the source.
- On the first sync after the upgrade there is no record, so every managed setting that differs is restored with a warning.
