---
slug: settings-gemini-global
parent: agup-v0-3-agent-surface-parity
use_case_ref: "step 2"
type: technical
status: ready
blocked_by: []
blocks: []
related: []
migration: none
tracker_ids: {github: 47}
---

# Deep-merge the global Gemini settings file

## Goal
As the operator maintaining one canonical agent-config source for Claude, Codex, and Gemini, I want agup to deep-merge canonical settings into the global `~/.gemini/settings.json` the same way it already does for Claude, so that a Gemini settings change propagates through the existing `agup sync` command instead of requiring a hand-edit of a JSON file Gemini itself also rewrites.

## Context
`GEMINI_ADAPTER.settingsSource`/`settingsTarget` currently return `null`, so the generic settings deep-merge block in `syncAgent` never runs for Gemini — only Claude's settings are managed today. Gemini settings are global-only (no project-scoped settings surface), and any pre-existing `~/.gemini/settings.json` must keep its unrecognized keys, since Gemini itself reads and rewrites that file.

## Acceptance Criteria
- [ ] `GEMINI_ADAPTER.settingsSource` returns `${agentsHome}/gemini/settings.json` and `settingsTarget` returns `${homeDir}/.gemini/settings.json`; no project-scoped Gemini settings target exists anywhere in the adapter or local-sync path.
- [ ] Syncing into an existing `~/.gemini/settings.json` that carries an unmanaged key and a managed key at a stale value retains the unmanaged key and overwrites the managed key to the canonical value (patch-wins deep merge).
- [ ] The written file uses 2-space indent + a trailing newline, and a second sync on an unchanged canonical source reports `changed: 0` for the settings target.

## Orientation
- `GEMINI_ADAPTER.settingsSource`/`settingsTarget` are the only lines this slice changes in the adapter registry — both currently `() => null` (`src/lib/adapter.ts:49-50`).
- The merge path this slice unblocks already exists and is adapter-generic, not Claude-specific: `syncAgent` calls `adapter.settingsSource`/`settingsTarget`, `deepMergeJson` (patch wins, scalar overwrite, `pv === undefined` skipped so a key can't be deleted), and writes `JSON.stringify(merged, null, 2) + "\n"` (`src/lib/sync.ts:122-138`) — already 2-space + trailing newline, so no new formatting logic is needed, only the adapter wiring.
- `writeFileIfChanged` (`src/lib/fs.ts:71-79`) is what makes the merge idempotent — byte-identical content is a no-op and produces no manifest churn.
- Precedent for the canonical source path convention: Claude's settings source is `${agentsHome}/claude/settings.json` → target `${homeDir}/.claude/settings.json` (`src/lib/adapter.ts:23-24`); this story's `gemini/settings.json` mirrors that same per-agent convention already used for instructions.

## Out of scope
- Codex `config.toml` surgical merge — separate slice `settings-codex-toml-global`.
- Gemini's own deprecated-key self-migration / `.orig` rewrite (G4) — tool-side behavior, excluded from the idempotency metric.
- Any new merge or formatting logic — the deep-merge path already exists generically; this slice only unblocks it for Gemini.
