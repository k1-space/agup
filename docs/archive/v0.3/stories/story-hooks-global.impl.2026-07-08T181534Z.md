# Impl log — story-hooks-global (#65)

Branch: `feat/65-hooks-global` (branched off `next`@f506a66)
Base sha at start of this slice: `6c2362d` (docs(plans): narrow #65 to Claude/Gemini, resolve #66 unresolved questions)

## Commits

1. `80dd160` — `fix(fs): dedupe JSON array elements by deep equality, not reference`
   Files: `src/lib/fs.ts`, `tests/lib/fs.test.ts`

## Commit-slicing deviation from the suggested 2-commit split

One combined commit, not test-then-fix. Reason: committing the two new test cases alone (assert
a merged array of length 1 for structurally-equal objects) would leave `bun run check` red at that
commit boundary against pre-fix `fs.ts` — exactly the scenario the story anticipated ("in practice
... one combined `fix(fs):` commit is usually cleanest"). TDD process was still followed: wrote
both new tests first, ran `bun test tests/lib/fs.test.ts`, watched the "dedupes structurally-equal
object array elements" case fail (array grew to 2 instead of staying at 1) against unmodified
`fs.ts`, then implemented `jsonDeepEqual` and the array-branch fix, then reran to confirm both new
cases and the pre-existing primitive-array case (`fs.test.ts:28-32`, now shifted a few lines down)
all pass.

## What changed

- Added `jsonDeepEqual(a, b)` in `src/lib/fs.ts` (below `isObject`): structural equality over
  `JsonValue | undefined` — arrays compared elementwise by length + recursive equality, objects
  compared by key-set + recursive equality, everything else falls back to `===`.
- `deepMergeJson`'s array-merge branch (`fs.ts:52-57` pre-fix) now dedupes via
  `merged.some((existing) => jsonDeepEqual(existing, item))` instead of `merged.includes(item)`.
- Parameter type is `JsonValue | undefined` (not `JsonValue`) because `tsconfig`'s
  `noUncheckedIndexedAccess` makes both array (`b[i]`) and object (`a[k]`/`b[k]`) indexed reads
  possibly-`undefined`; widening the signature was simpler than narrowing at every call site, and
  `undefined` correctly falls through to "not equal" unless both sides are literally the same
  reference (`a === b` short-circuit, which also handles `undefined === undefined`).

## AC progress (narrowed to Claude/Gemini per the story's Out-of-scope/Resolved sections)

- **AC1** (hook propagates via `agup sync` into native `settings.json` shape): DONE, but not by
  new code — confirmed (not assumed) this was already true pre-fix. `sync.ts:123-135`'s settings
  merge is generic key/value merge with no hook-specific branching (grep for "hook" across
  `src/lib/sync.ts` and `src/lib/adapter.ts` returns zero matches), and Claude/Gemini both route
  through `mergeJsonSettings` → `deepMergeJson` (`adapter.ts:58-59`, `95-96`). A hook object landing
  under a `hooks` key in the canonical settings source merges through unchanged on first sync; this
  was never broken. What was broken (AC2) is what happens on *re*-sync.
- **AC2** (two `agup sync` runs on unchanged source → zero duplicated hook entries, primitive dedupe
  preserved): DONE. This was the actual defect and the whole point of the fix.
  - New test "dedupes structurally-equal object array elements" (`tests/lib/fs.test.ts`): a hook-
    shaped object (`{ matcher, hooks: [{ type, command }] }`) present in both base and patch (as two
    distinct object references with identical structure, mirroring two separate `JSON.parse` reads)
    merges to an array of length 1, not 2. Failed pre-fix (grew to 2), passes post-fix.
  - New test "appends structurally-different object array elements": a genuinely different hook
    object in the patch still gets appended — proves the fix doesn't over-suppress, only dedupes
    true structural matches.
  - Existing test "concats and dedupes arrays" (`fs.test.ts`, primitive strings, originally at
    lines 28-32, now a few lines earlier in file order since the two new tests were inserted right
    after it) still passes unmodified — structural equality subsumes `===` for primitives, so no
    regression.
  - Byte-stability corollary (re-merge is a no-op → `writeFileIfChanged` reports "0 changed"): not
    separately tested at the `fs.test.ts` level beyond the array-dedupe assertion itself, since
    `deepMergeJson` returning an unchanged array for unchanged input is exactly what makes
    `JSON.stringify` output byte-identical on the next `mergeJsonSettings` call — no new code path
    to exercise beyond what the dedupe test already covers. Did not add a redundant
    `writeFileIfChanged`-level integration test for this since `sync.ts`/`sync-global-subagents`
    style tests weren't in scope per the story's Orientation (which pointed at `fs.ts`/
    `fs.test.ts` only) and the story didn't ask for one.
- **AC3** (tool loads synced hook natively, no manual edit): DONE, same basis as AC1 — Claude/Gemini
  read their own native `settings.json`; nothing in this fix changes the write target or format,
  only the merge's dedupe correctness. No new test needed beyond AC1/AC2's coverage.

Nothing deferred. No Codex/`codex-config.ts` changes — confirmed via `git diff --stat` before
committing that only `src/lib/fs.ts` and `tests/lib/fs.test.ts` changed.

## Gotchas

- `git add src/lib/fs.ts tests/lib/fs.test.ts` printed an "ignored by one of your .gitignore files"
  warning and returned nonzero (breaking a chained `&&` before the `git commit` ran once). This is
  the same wrinkle documented in `story-subagents-global.impl.2026-07-08T164627Z.md`: the user's
  global `~/.gitignore_global` has a bare `lib` pattern that matches `src/lib/` and `tests/lib/` in
  this repo, but since both files are already tracked, `git add` still staged them despite the
  warning/exit-code (verified via `git diff --cached --stat` before committing). Re-ran `git commit`
  directly against the already-staged index; commit succeeded with the pre-commit hook green.
- Initial `bun run check` failed at `format:check` only (`tests/lib/fs.test.ts` line-wrap on the
  first new test's single-line `expect(...)`); fixed with `bunx oxfmt --write` on that one file
  before proceeding — no logic change.
- Initial `bun run check` then failed at `typecheck`: `jsonDeepEqual(a: JsonValue, b: JsonValue)`
  didn't accept the `JsonValue | undefined` produced by indexed array/object access under
  `noUncheckedIndexedAccess`. Fixed by widening both parameters to `JsonValue | undefined` (see
  "What changed" above) rather than adding non-null assertions or narrowing casts at each call site.

## Sentinel

<impl>DONE</impl>
