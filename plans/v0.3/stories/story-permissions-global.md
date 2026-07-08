---
slug: permissions-global
parent: agup-v0-3-global-only
use_case_ref: "main scenario, steps 1–2"
type: behavioral
status: ready
blocked_by: [subagents-global]
blocks: []
related: [hooks-global]
migration: none
tracker_ids: {github: 66}
---

# Sync permissions to every tool's global config

## Goal
As the operator maintaining one canonical agent-config source, I want a permission edit synced to
Claude, Codex, and Gemini's global config in one `agup sync`, so that no per-tool permission file is
hand-maintained and every agent enforces the same guardrails.

## Context
Permissions are per-agent settings **content**, not cross-agent canonical (impl-notes:34-35). Unlike
subagents (one `base/subagents/*.md` → all three), a permission change is edited in each tool's own
canonical settings source and rides the existing settings merge (`sync.ts:123-135`):

- **Claude** — `permissions` block in canonical `claude/settings.json` → `~/.claude/settings.json`
  via `mergeJsonSettings`. Already present today (`~/.config/agents/claude/settings.json:6-280`:
  `allow`/`deny` string arrays + scalar `defaultMode`).
- **Codex** — approval/sandbox keys in canonical `codex/config.toml` → `~/.codex/config.toml` via
  `mergeCodexConfig` (surgical TOML). Not yet in the canonical source — new content.
- **Gemini** — keys in canonical `gemini/settings.json` → `~/.gemini/settings.json` via
  `mergeJsonSettings`, **plus** a net-new file target `~/.gemini/policies/*.toml` — the only
  brand-new file target in v0.3 (impl-notes:30,35). No code writes it today (zero `policies` refs in
  `src/`).

Permission `allow`/`deny` are string arrays, so `deepMergeJson`'s `includes`-dedup (`fs.ts:52-57`)
already keeps them idempotent — unlike the object-array hooks that break it (that fix is hooks-global's).

## Acceptance Criteria
1. A canonical permission edit + `agup sync` propagates to all three globals: Claude
   `~/.claude/settings.json`, Codex `~/.codex/config.toml`, Gemini `~/.gemini/settings.json` **and**
   the net-new `~/.gemini/policies/*.toml`.
2. Re-run on unchanged source writes nothing: no duplicated `allow`/`deny` entry, no rewritten
   in-place TOML value, no rewritten policy file (`writeFileIfChanged` short-circuits on equal bytes).
3. Each tool loads its synced permissions natively on next run — no manual fixup; Gemini reads
   `policies/*.toml` as a policy source.

## Orientation
Settings seam permissions ride, and that the new Gemini policies target extends:
- Settings write block — `sync.ts:123-135` (reads `settingsSource`/`settingsTarget`, applies
  `settingsMerge`, `writeFileIfChanged`).
- Adapter settings fields — `adapter.ts:23-24` (`settingsSource`/`settingsTarget`), `adapter.ts:29`
  (`settingsMerge`). Gemini wiring — `adapter.ts:94-96`.
- Merge strategies — `mergeJsonSettings` (`fs.ts:71-75`) → `deepMergeJson` (`fs.ts:46-65`, array
  dedup `52-57`); `mergeCodexConfig` (`codex-config.ts:136-146`).
- Precedent for a per-slug global file-writer (the shape a `policies/*.toml` writer mirrors) —
  `materializeGlobalSubagents` (`sync.ts:140-171`) + adapter `globalSubagentsDir`/`globalSubagentFile`
  (`adapter.ts:39-42`). The current adapter carries exactly one settings target per tool, so Gemini's
  second target is genuinely net-new machinery.

Impl-notes anchors verified against code, all correct: `fs.ts:52-57` (array dedup), `adapter.ts:39-42`
(global-subagent fields), `sync.ts:140` (`materializeGlobalSubagents`), permissions row impl-notes:30.

## Out of scope
- Subagents → `subagents-global`.
- Hooks → `hooks-global`, which also **owns** the structural object-array-dedupe fix in
  `deepMergeJson`; permission string-arrays already dedup, so this story consumes that fix, doesn't
  spec it.
- Codex override-shadow + byte-budget warnings → `guardrails-silent-defeat`.
- Subagent body content; local / per-project delivery (PRD Non-Goals).

## Unresolved questions
- Gemini `policies/*.toml` schema + load semantics unverified from docs: which keys, one file vs many,
  and does the canonical source live at `gemini/policies/*.toml` or derive from `gemini/settings.json`?
  Confirm Gemini actually loads it before impl (epic Risk, PRD Unresolved: native-fidelity per surface).
- Adapter shape for Gemini's second target: add a `policies` triple, or a per-file writer modeled on
  `globalSubagentFile`/`materializeGlobalSubagents`? Decide in impl.
- Do Codex permission keys (`approval_policy`, `sandbox_mode`, `[sandbox_workspace_write]`) belong in
  canonical `codex/config.toml` yet — verify against the installed Codex config schema before adding.
- "One canonical edit" for permissions = three per-tool edits (per-agent content), not one shared
  artifact like subagents. Confirm this framing against the epic's single-artifact main scenario.
