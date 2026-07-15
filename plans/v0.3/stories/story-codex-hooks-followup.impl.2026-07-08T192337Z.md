# Impl log — story-codex-hooks-followup (#69)

Branch: `feat/69-codex-hooks-followup` (base sha `f5faaaf` — docs(plans): author
codex-hooks-followup story, start #69)

## Commits

1. `1e3c8c8` — `feat(codex-config): deliver canonical hook blocks as TOML array-of-tables`
   Files: `src/lib/codex-config.ts`, `tests/lib/codex-config.test.ts`

Single commit: the parser (`parseHookBlocks`), the structural-equality dedupe
(`canonicalizeHookBlock`), and the apply/insert path (`applyHookBlocks`) are one cohesive
seam wired together through `mergeCodexConfig` — none of the three is independently useful
or revertable without the others, so splitting them would have been artificial. Test-first:
wrote the 6 new hook-block tests, watched 3 fail red (delivery + multi-event + hand-added
coexistence assertions — the dedupe/foreign-untouched tests passed trivially pre-implementation
since nothing existed yet to violate them), then implemented until green. `bun run check`
(format/lint/typecheck/test via lefthook pre-commit) green at the commit boundary.

Also folded in a small dedup cleanup: `parseScalarField` (the key/value-token line parser I
introduced for hook fields) is byte-identical logic to what `parseManagedEntries` had inline
already, so I extracted it to one shared function used by both, rather than leaving two copies.
Directly caused by this change (I introduced the second copy), not unrelated cleanup.

## AC progress

- **AC1** (canonical hook propagates to `~/.codex/config.toml` as native array-of-tables,
  loads with no manual edit): DONE. `parseHookBlocks` extracts `[[hooks.<Event>]]` blocks
  (with nested `[[hooks.<Event>.hooks]]` sub-entries) from the canonical source;
  `applyHookBlocks` appends any not already present in the target via `serializeHookBlock`,
  which emits valid native TOML array-of-tables syntax (blank line before each nested
  sub-header, matching the existing EOF-append blank-line convention already used by
  `applyEntry`'s case-3 path). Covered by "delivers a canonical hook block..." and "delivers
  hook blocks for multiple distinct events".

- **AC2** (re-run on unchanged source is a zero-duplicate no-op; dedupe is structural, not
  raw-text/key-order-sensitive): DONE. `canonicalizeHookBlock` normalizes field order within
  a block's own top-level fields and within each nested `hooks` entry (sorted `key=value`
  strings), then JSON-stringifies `{event, fields, nested}` for a stable comparison key.
  I *did* narrow one axis of "structural": the sequence of nested `[[hooks.<Event>.hooks]]`
  entries within a block is compared in order, not as an unordered set — multiple hooks under
  one event conceptually run in listed order, so reordering them is a meaningful change, unlike
  reordering scalar fields within one entry. Documented in the code comment above
  `canonicalizeFields`. Covered by "is idempotent: merging an unchanged hook block twice..."
  and "dedupes a hook block already present with its fields authored in a different order".

- **AC3** (existing scalar managed-key merge behavior unaffected): DONE, unmodified — all 10
  pre-existing tests in `tests/lib/codex-config.test.ts` (including the `[[skills.config]]`
  untouched-foreign-block case at what were lines 35-62) still pass byte-identical, no test
  edits. `parseManagedEntries`'s `skip` flag still treats every `[[...]]` header as unmanaged
  for the scalar-key path — the new hook-block path is a fully separate parse over the same
  text, so the two never interfere. Also added one new integration test ("leaves a foreign
  array-of-tables block untouched when delivering a hook block") combining hooks + a foreign
  `[[skills.config]]` block in the *same* file, since that combination wasn't previously
  exercised and is a genuinely new interaction surface introduced by this story.

- **AC4** (foreign/hand-added array-of-tables under the same `[[hooks.<Event>]]` array not
  deleted or mangled; if canonical vs. hand-added can't be told apart safely, document the
  limitation): DONE, with a documented boundary rather than provenance-tracking. The apply path
  *only ever appends* — it never rewrites or removes any existing line, so hand-added hook
  blocks are structurally safe from deletion/mangling by construction, independent of whether
  they can be distinguished from canonical ones. The one real limitation, documented in the
  domain-model comment (`src/lib/codex-config.ts:18-27`) and the `canonicalizeHookBlock`
  comment: dedupe is purely content-based, so (a) a hand-added block that happens to be
  byte-for-byte structurally identical to a canonical one is indistinguishable from "already
  delivered" — harmless, since both outcomes are content-identical, no data loss either way;
  and (b) editing a canonical block's fields in the source does not update/replace the
  previously-delivered stale copy already sitting in the target — it adds a new block alongside
  it rather than replacing it (no "replace whole block" semantics, only "add if missing"). I
  did not build provenance tracking (e.g. a marker comment or fingerprint) to distinguish
  canonical-delivered-stale from hand-added, per the story's explicit allowance to document
  this rather than risk guessing wrong and deleting operator data. Covered by "keeps a
  hand-added hook block for the same event untouched alongside the newly delivered one".

## Other narrowing / edge cases worth flagging

- A pathological interleaving edge case is NOT handled specially: if a foreign array-of-tables
  header (e.g. `[[skills.config]]`) appears *between* a `[[hooks.PreToolUse]]` header and its
  intended `[[hooks.PreToolUse.hooks]]` nested block, `parseHookBlocks` resets tracking state at
  the foreign header, so that nested sub-block is silently not attributed to the parent event
  (not corrupted — `lines` is never rewritten for existing content — just not recognized as
  "already present" for dedupe purposes, so a source block matching it could theoretically be
  re-appended). This requires a hand-edited file with genuinely unusual interleaving to trigger;
  canonical sources this tool authors never produce it. Not covered by a test — no realistic
  trigger path from this tool's own output.
- Comments inside a *newly inserted* hook block from source are not preserved:
  `serializeHookBlock` only re-emits parsed key/value fields, not original comment lines. This
  matches the existing scalar-merge model's scope (it doesn't preserve mid-region comments on
  newly-appended keys either) — not a new limitation introduced by this story, just inherited.

## Test count

16 tests in `tests/lib/codex-config.test.ts` (10 pre-existing, unmodified + 6 new). Full suite:
199 pass / 0 fail across 19 files (`bun run check` green: format, lint, typecheck, test).
