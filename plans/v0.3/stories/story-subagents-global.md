---
slug: subagents-global
parent: agup-v0-3-global-only
use_case_ref: "main scenario, steps 1–2"
type: technical
status: ready
blocked_by: []
blocks: [hooks-global, permissions-global]
related: []
migration: none
tracker_ids: {github: 64}
---

# Sync subagents to every tool's global dir from one canonical source

## Goal
As the operator maintaining one canonical agent-config source, I want each subagent in
`base/subagents/*.md` to materialize into all three tools' GLOBAL subagent dirs in native
format on `agup sync`, so that a single canonical edit propagates everywhere and no per-tool
subagent file is hand-maintained.

## Context
The global-subagent seam already exists and Codex ships through it today: `AgentAdapter` carries
`globalSubagentsDir` + `globalSubagentFile` (`adapter.ts:39,42`), and `materializeGlobalSubagents`
(`sync.ts:140`) writes one file per canonical subagent for every adapter that populates them.
Codex is wired (`adapter.ts:77-82`); Claude and Gemini are NOT — both return `null` from
`globalSubagentsDir` (`adapter.ts:61,99`), so they materialize nothing globally.

The build carries a now-dead local-delivery path alongside it: `sync-local.ts` (rules +
subagents into `<project>/.claude|.gemini`), `git-exclude.ts`, the `--local`/`--project` flags
(`commands/sync.ts`, `cli.ts`), and the adapter's local-only fields `subagentsTargetDir` /
`transformSubagent` (`adapter.ts:32,35`). The refuted "Codex-local-inert / read-scope-requires-local"
premises are gone; local delivery is not a product surface. This slice removes it.

Removing it must NOT drop `transformGeminiSubagent` (`subagent-gemini.ts:32`): PR #45 entangled
that reusable allowlist transform with local delivery. Gemini's global materialization reuses it.

## Acceptance Criteria

1. **One source → three native files, idempotent.** After editing one `base/subagents/<slug>.md`
   and running `agup sync`, all three global files regenerate:
   - `~/.claude/agents/<slug>.md` — verbatim canonical markdown.
   - `~/.codex/agents/<slug>.toml` — transformed (unchanged from today).
   - `~/.gemini/agents/<slug>.md` — frontmatter reduced to the Gemini allowlist.
   A second `agup sync` with no source change writes nothing (0 in `changed`).

2. **Native fidelity, verified not assumed.**
   - Codex TOML emits exactly the keys the installed `codex` build reads —
     `name`, `description`, `model_reasoning_effort`, `model`, `developer_instructions`
     (`subagent-codex.ts:53-66`), NOT `effort` / `mcp`. Confirm against the installed `codex`
     binary before closing, not against doc prose.
   - Gemini frontmatter contains only allowlisted keys (`subagent-gemini.ts:15-26`); every
     unknown key is stripped (Gemini rejects the whole file on any unrecognized key).
   - Claude file is byte-identical to the canonical source.

3. **Local machinery fully removed, `bun run check` green.**
   - `src/lib/sync-local.ts` and `src/lib/git-exclude.ts` deleted.
   - `--local` / `--project` gone from `commands/sync.ts` and both help blocks in `cli.ts`;
     `SyncLocalError` re-export/import removed (`commands/sync.ts:10`, `cli.ts:1,42`).
   - Adapter local-only fields removed: `subagentsTargetDir` / `transformSubagent` declarations
     (`adapter.ts:32,35`) and all per-adapter values (`adapter.ts:60,76,97-98`).
   - Dead tests deleted: `tests/lib/sync-local.test.ts`, `tests/lib/sync-local-subagents.test.ts`,
     `tests/lib/sync-local-subagents-gemini.test.ts`, `tests/lib/git-exclude.test.ts`,
     `tests/commands/sync-local-wiring.test.ts`.
   - Tests asserting the removed surface updated, not left red: `tests/smoke.test.ts:60-64,70`
     (help mentions `--local`) and the `subagentsTargetDir` assertions in
     `tests/lib/adapter.test.ts:45-46` + `tests/lib/adapters-registry.test.ts:39-40,81-82`.
   - No dead reference to `syncLocal`, `ensureGitExclude`, `subagentsTargetDir`, `transformSubagent`,
     `--local`, or `--project` remains in `src/` or `tests/`. `bun run check` passes.

4. **Per-target effort validation isolates the failure.** A subagent whose effort value is
   out-of-set for a target (`isValidEffort`, `effort.ts:16`) fails ONLY that target: no file
   written for it, an error naming the subagent + target + value, non-zero exit
   (`sync.ts:156-161` → `commands/sync.ts:86`). Every other subagent and every other target still
   syncs. Adding Claude + Gemini global delivery preserves this isolation (regression guard).

## Orientation
Anchors verified against the tree on branch `chore/v0.3-plans-global-only`:

- `src/lib/adapter.ts:8-12` — `GlobalSubagentFile` type (`fileName`, `content`, `effort`).
- `src/lib/adapter.ts:39,42` — `globalSubagentsDir` + `globalSubagentFile` fields (the seam).
- `src/lib/adapter.ts:61,99` — Claude and Gemini `globalSubagentsDir` currently `null` (the gap).
- `src/lib/adapter.ts:77-82` — Codex wiring: dir `~/.codex/agents`, file via `transformCodexSubagent`.
- `src/lib/adapter.ts:32,35,60,76,97-98` — local-only fields to delete (declarations + values).
- `src/lib/sync.ts:32` — `runSync` loops adapters; `:137` calls `materializeGlobalSubagents` per adapter.
- `src/lib/sync.ts:140-171` — `materializeGlobalSubagents`: reads `base/subagents/*.md`, writes one
  file per subagent for the adapter, `writeFileIfChanged` gives idempotency.
- `src/lib/sync.ts:156-161` — per-target effort guard: invalid → push error + `continue` (skips only
  that file).
- `src/commands/sync.ts:85-86` — errors printed, `process.exitCode = 1`.
- `src/lib/effort.ts:6-19` — `CODEX_EFFORTS` / `CLAUDE_EFFORTS` sets + `isValidEffort(target, value)`.
- `src/lib/subagent-codex.ts:53-66` — serializer emitting the Codex key set; effort target `"codex"` (`:78`).
- `src/lib/subagent-gemini.ts:15-26,32` — `ALLOWLIST` + `transformGeminiSubagent` (KEEP; reuse for global).
- `src/lib/sync-local.ts`, `src/lib/git-exclude.ts` — files to delete.
- `src/commands/sync.ts:4-10,20,32,38-70`, `src/cli.ts:1,12,23-24,42` — `--local`/`--project` surface to remove.
- `package.json:13` — `check` = `format:check && lint && typecheck && test`.

Impl-notes anchors corrected while verifying:
- Impl-notes says `sync.ts:140 (materializeGlobalSubagents, loops ALL adapters)`. It does not loop
  adapters — `runSync` (`sync.ts:32`) loops adapters and calls it once per adapter; the function
  itself loops the canonical subagent files. Behavior is right; the "loops ALL adapters" phrasing is not.
- Impl-notes cleanup checklist lists tests `sync-local*.test.ts, git-exclude.test.ts` but omits
  `tests/commands/sync-local-wiring.test.ts` (outside `tests/lib/`) and the three files that merely
  ASSERT on the removed surface (`smoke.test.ts`, `adapter.test.ts`, `adapters-registry.test.ts`).
  Those must be updated for `bun run check` to pass — captured in AC3.
- Codex serializer emits `model_reasoning_effort`/`model` but NOT `mcp_servers`, despite impl-notes
  listing `mcp_servers` among Codex keys. AC2 pins the emitted set to the serializer + installed build.

## Out of scope
- Hooks global delivery → `hooks-global`.
- Permissions + Gemini `policies/*.toml` → `permissions-global`.
- Guardrails / Codex byte-budget truncation warning → `guardrails-silent-defeat`.
- Subagent BODY content — this slice moves files, it does not author or edit their instructions.
