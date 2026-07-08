---
slug: settings-codex-toml-global
parent: agup-v0-3-agent-surface-parity
use_case_ref: "step 2"
type: technical
status: ready
blocked_by: []
blocks: []
related: []
migration: none
tracker_ids: {github: 48}
---

# Surgically merge the global Codex TOML config

## Goal
As the operator maintaining one canonical agent-config source for Claude, Codex, and Gemini, I want `agup sync` to surgically merge managed keys into the global `~/.codex/config.toml` so that Codex settings stay under canonical control without agup ever clobbering my own comments, key order, or unmanaged keys.

## Context
Codex's `settingsSource`/`settingsTarget` adapter fields return `null` today (`src/lib/adapter.ts:36-37`), so the sync engine's only materialize-not-symlink surface merges Claude's `settings.json` alone — Codex's `config.toml` is never touched by agup. `config.toml` is Codex's own hand-edited file (comments, ordering, unmanaged keys the operator sets directly), so a merge that isn't format-preserving would corrupt it on first sync.

## Acceptance Criteria
- [ ] A zero-runtime-dependency (Bun + stdlib only) editor merges canonical managed keys into an existing global `~/.codex/config.toml`: each managed key present is updated in place to the canonical value, each managed key absent is appended, and every comment, key order, and unmanaged/unknown key is left byte-identical — never a full re-serialize.
- [ ] A round-trip test against a comment-laden fixture carrying (a) a pre-existing unknown key and (b) a managed key at a stale value asserts the unknown key plus its comments/order survive unchanged and the managed key is overwritten to canonical.
- [ ] Codex's `settingsSource`/`settingsTarget` adapter fields are non-null and flow through the same materialize-not-symlink path as Claude's settings; running `agup sync` twice unchanged reports `changed: 0` for the Codex settings target.

## Orientation
- Codex `settingsSource`/`settingsTarget` currently return `null` (`src/lib/adapter.ts:36-37`); Claude's are the only live pair (`:23-24`).
- The existing Claude settings-merge block in `sync.ts` is the template to extend: read source, read-or-empty target, merge, `writeFileIfChanged`, manifest-record — same shape, swap in a TOML merge function where Claude's uses `deepMergeJson`.
- `deepMergeJson` (`src/lib/fs.ts`) is JSON-only (patch-wins, scalar overwrite) and doesn't parse TOML — this story needs its own surgical TOML editor, not a reuse of `deepMergeJson`.
- X5 verification found Codex's own `config.toml` writes are already format-preserving surgical edits that tolerate unknown keys, and `codex exec` never writes config — this story's merge contract matches Codex's own behavior, not a new constraint on it.
- Substantial slice, not a thin wrapper: a hand-rolled, line-oriented TOML editor plus its round-trip fixture is the bulk of the work — the PRD's "flag cleared" verdict is about Codex tolerating merges, not about editor feasibility being solved.

## Out of scope
- Full TOML spec (arrays of tables, nested inline tables, multi-line strings) — support only what canonical managed settings need.
- Project-scoped Codex settings — settings are global-only.
- Gemini's `settings.json` merge — separate story (`settings-gemini-global`).
- Codex subagent TOML output (`~/.codex/agents/*.toml`) — separate story (`subagent-codex-toml-global`), a different file with a whole-file-generation contract, not this patch-merge contract.
