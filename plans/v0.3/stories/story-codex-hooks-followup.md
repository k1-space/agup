---
slug: codex-hooks-followup
parent: agup-v0-3-global-only
use_case_ref: "main scenario, steps 1–2, 4"
type: behavioral
status: ready
blocked_by: [hooks-global]
blocks: []
related: [hooks-global]
migration: none
tracker_ids: {github: 69}
---

# Deliver Codex hook sync (array-of-tables merge)

## Goal
As the operator maintaining one canonical agent-config source, I want a hook I author to
propagate to Codex's global `~/.codex/config.toml` on `agup sync`, so Codex has the same hook
parity Claude/Gemini got from `hooks-global` (#65).

## Context
Split out of #65 during that story's implementation planning. Confirmed via
`developers.openai.com/codex/config-advanced.md` ("Hooks" section): Codex's `[hooks]` is TOML
**array-of-tables** — `[[hooks.PreToolUse]]` nesting `[[hooks.PreToolUse.hooks]]` — not a scalar
table, unlike every managed key `mergeCodexConfig` currently handles.

`mergeCodexConfig`'s `parseManagedEntries` (`src/lib/codex-config.ts:90-116`) parses only scalar
`key = value` lines into `ManagedEntry{tablePath, key, valueText}`. It tracks a `skip` flag
(`codex-config.ts:93`) that goes true on any `[[...]]` header (`codex-config.ts:96-99`) and stays
true until the next `[...]` header (`codex-config.ts:100-104`) — so **every** line inside any
array-of-tables block, hook or otherwise, is currently treated as unmanaged and left untouched
(`applyEntry`, `codex-config.ts:140-170`, never runs on it). This is confirmed by an existing
regression test (`tests/lib/codex-config.test.ts:35-62`, the `[[skills.config]]` case) that must
keep passing byte-identical.

`mergeCodexConfig` never extracts entries *from* a canonical `[[hooks...]]` source either — the
same `skip` logic applies when parsing `source`. So today it can neither deliver nor dedupe Codex
hook blocks. This is a materially different, riskier change than #65's JSON structural-dedupe fix
(`deepMergeJson`, `fs.ts:46-65`): it needs whole-block parsing, insertion, and deep-equality
dedupe of nested array-of-tables (`[[hooks.PreToolUse]]` containing `[[hooks.PreToolUse.hooks]]`),
not a single-key replace.

## Acceptance Criteria
1. A hook authored in Codex's canonical `codex/config.toml` source propagates on `agup sync` to
   `~/.codex/config.toml` as native `[[hooks.<Event>]]` / `[[hooks.<Event>.hooks]]` array-of-tables
   entries — Codex loads it with no manual edit (AC1+AC3 combined: no separate manual-load check
   needed beyond native TOML syntax correctness, since Codex parses any valid TOML natively).
2. Running `agup sync` twice on unchanged source yields zero duplicated hook blocks: dedupe is
   **structural** across the full nested block (parent `[[hooks.<Event>]]` plus every nested
   `[[hooks.<Event>.hooks]]` entry it contains), not just the outer table header or raw text
   equality that would miss reordered-but-equivalent keys.
3. Existing surgical scalar-key merge behavior for all other managed Codex keys is unaffected —
   `tests/lib/codex-config.test.ts`'s existing cases (including the `[[skills.config]]`
   untouched-foreign-block case) still pass unmodified.
4. A foreign (non-canonical) array-of-tables block already in the target — including a *different*
   `[[hooks.<Event>]]` entry the operator added by hand outside the canonical source, if that's
   distinguishable — is not deleted or mangled by the new merge path. If canonical hooks and
   hand-added hooks under the same `[[hooks.<Event>]]` array can't be told apart safely, document
   that limitation rather than silently risking data loss (design decision for the implementer;
   surface it in the impl log if it constrains the approach).

## Orientation
- `src/lib/codex-config.ts:1-21` — domain-model header comment: managed keys are scalar
  `(tablePath, key)` pairs today; array-of-tables are explicitly out of that model. This story
  extends the model — update the comment to describe the new block-managed case alongside it.
- `src/lib/codex-config.ts:90-116` — `parseManagedEntries`: the `skip` flag (line 93, set at
  96-99, cleared at 100-104) is the exact seam that currently discards all array-of-tables
  content, source and target alike.
- `src/lib/codex-config.ts:140-170` — `applyEntry`: scalar 3-case logic (replace in place / append
  in region / append new table at EOF). A parallel path is needed for whole-block entries; whether
  it shares `applyEntry` or is a sibling function is an implementation choice.
- `src/lib/codex-config.ts:172-182` — `mergeCodexConfig`: the entry point and the only exported
  symbol; whatever new parse/apply path is added must be threaded through here.
- `tests/lib/codex-config.test.ts:35-62` — the regression test for existing skip behavior
  (`[[skills.config]]` untouched). AC3's regression guard.
- `src/lib/adapter.ts:80-81` — Codex `settingsSource`/`settingsTarget`
  (`${agentsHome}/codex/config.toml` → `~/.codex/config.toml`); no adapter-level change expected,
  this story is confined to `codex-config.ts`.
- `src/lib/sync.ts:122-133` — settings merge call site (`adapter.settingsMerge(...)`); unchanged,
  confirms the seam is entirely inside `mergeCodexConfig`.
- Doc citation already resolved (no re-verification needed):
  `developers.openai.com/codex/config-advanced.md`, "Hooks" section — array-of-tables shape
  confirmed during #65's planning.

## Out of scope
- Claude/Gemini hook delivery (delivered by #65, already merged).
- Codex byte-budget truncation / override-shadow warnings → `guardrails-silent-defeat`.
- Any change to how Claude/Gemini hooks merge (`deepMergeJson`, `fs.ts`) — untouched by this story.

## Resolved
- Doc-confirmed array-of-tables shape and the `skip`-flag seam — carried over from #65's
  planning, re-verified directly against current `codex-config.ts` source before dispatch
  (2026-07-08): line numbers above are read from the file, not assumed from the older #65 story.
