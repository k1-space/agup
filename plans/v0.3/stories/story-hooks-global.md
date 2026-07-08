---
slug: hooks-global
parent: agup-v0-3-global-only
use_case_ref: "main scenario, steps 1–2, 4"
type: behavioral
status: ready
blocked_by: [subagents-global]
blocks: []
related: [permissions-global]
migration: none
tracker_ids: {github: 65}
---

# Sync hooks to each tool's global config idempotently

## Goal
As the operator maintaining one canonical agent-config source, I want a hook I author to
propagate to every tool's global settings on `agup sync` — and stay a single entry across
re-runs — so that no hook is hand-copied per tool and no re-run silently multiplies it.

## Context
Hooks are not a cross-agent canonical surface; they are per-agent settings *content*. They
ride the existing settings merge already wired at `sync.ts:123-135`: the canonical settings
source for each tool is merged into that tool's global target — Claude `~/.claude/settings.json`,
Gemini `~/.gemini/settings.json`, Codex inline in `~/.codex/config.toml`. No hook-specific code
exists (grep of `src/` for "hook" is empty); a hook is just an ordinary key in that settings
payload.

That ride exposes a defect. Claude and Gemini merge JSON via `deepMergeJson` (`fs.ts:46-65`).
Its array branch (`fs.ts:52-57`) dedupes elements by primitive `.includes` (`fs.ts:55`). A hook
definition is an **object** inside an array (e.g. Claude's `hooks.PreToolUse[]` entries). Two
structurally-equal hook objects parsed from separate reads are distinct references, so
`.includes` never matches — every re-merge pushes the hook again and it accumulates. The
existing test only exercises primitive string arrays (`fs.test.ts:28-32`), which is why the
object-accumulation break is uncaught. This story fixes it: dedupe object array elements
**structurally** (deep-equal), so a re-merge of an already-present hook is a no-op and the
settings file is byte-stable, letting `writeFileIfChanged` (`fs.ts:77`) write nothing on a
clean re-run.

## Acceptance Criteria
1. A hook authored in a tool's canonical settings source propagates on `agup sync` to that
   tool's global settings target in native shape — Claude/Gemini as a `hooks` entry in the
   respective `settings.json`. (Codex hook delivery is out of scope — see Out of scope.)
2. Running `agup sync` twice on unchanged source yields **zero** duplicated hook entries: the
   Claude/Gemini JSON merge dedupes object array elements by deep equality, so re-merging an
   already-present hook object is a no-op and the second run writes nothing. Existing primitive
   array dedupe is preserved (structural dedupe subsumes it — `fs.test.ts:28-32` still passes).
3. Each tool loads the synced hook natively on next run — Claude/Gemini from `settings.json`
   `hooks` — with no manual edit.

## Orientation
- `src/lib/fs.ts:46-65` — `deepMergeJson`. Array branch `fs.ts:52-57`; the defect is the single
  line `fs.ts:55` (`if (!merged.includes(item)) merged.push(item)`) — primitive `.includes`
  never matches distinct object references, so hook objects accumulate.
- `src/lib/fs.ts:74` — `mergeJsonSettings` → `deepMergeJson`; the Claude/Gemini merge entry.
- `src/lib/fs.ts:77` — `writeFileIfChanged`; zero-write idempotency gate once the merge is
  byte-stable.
- `src/lib/sync.ts:123-135` — settings merge call site; the merge is invoked at `sync.ts:127`
  (`adapter.settingsMerge(...)`), gated on the source existing (`sync.ts:125`).
- `src/lib/adapter.ts:58-59`, `95-96` — Claude / Gemini `settingsTarget` (`settings.json`) with
  `settingsMerge = mergeJsonSettings`; both hit the `deepMergeJson` path.
- `src/lib/adapter.ts:73-75` — Codex `settingsTarget` (`config.toml`) with
  `settingsMerge = mergeCodexConfig` — a **different** path from the JSON merge.
- `src/lib/codex-config.ts:136` — `mergeCodexConfig`: surgical replace-in-place of managed
  *scalar* keys; idempotent by construction (no accumulation). It skips array-of-tables
  `[[...]]` (`codex-config.ts:57`, `60-63`, `69`), so the JSON fix does not touch Codex.
- `tests/lib/fs.test.ts:28-32` — the sole array test, primitive strings only; add an
  object-element case that fails before the fix (a hook object present in both base and patch
  must appear once).

Impl-notes anchor: `impl-notes-agup-v0-3-global-only.md:60-61` cites `deepMergeJson (fs.ts:52-57)`.
Refined — the function spans `fs.ts:46-65`; `52-57` is only its array-merge branch, and the
primitive-`.includes` defect is the single line `fs.ts:55`.

## Out of scope
- Subagents (cross-agent canonical surface) → `subagents-global`.
- Permissions and Gemini `policies/*.toml` → `permissions-global`.
- Codex byte-budget truncation and override-shadow warnings → `guardrails-silent-defeat`.
- Subagent body content, local / per-project delivery, skills / commands / MCP (PRD non-goals).
- **Codex hook delivery.** Confirmed via `developers.openai.com/codex/config-advanced.md`
  ("Hooks" section): Codex's `[hooks]` is TOML array-of-tables — `[[hooks.PreToolUse]]` nesting
  `[[hooks.PreToolUse.hooks]]` — not a scalar table. `mergeCodexConfig`'s `parseManagedEntries`
  (`codex-config.ts:60-63`) explicitly treats `[[...]]` lines as unmanaged and skips them by
  design (comment: "not a managed scalar table"): it never extracts hook entries from a canonical
  `[hooks]` source, so it can neither deliver nor dedupe them. That's a different, riskier change
  (parsing/inserting/deduping whole array-of-tables blocks) than this story's JSON
  structural-dedupe fix. Filed as a separate follow-up issue; tracked outside this story.

## Resolved
- Codex hooks ride `mergeCodexConfig`, not `deepMergeJson` (confirmed — see Out of scope). Scope
  narrowed to Claude/Gemini per user decision 2026-07-08; Codex array-of-tables hook merge is a
  follow-up issue, not part of AC1/AC3 here.
