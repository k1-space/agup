# PLAN.md — orchestrator control (v0.3). For me, not humans.

> #64/#65/#66/#69 all merged to `next` (PR #68 → f506a66, PR #70 → ef3276e, PR #71 → 9f3b519,
> PR #72 → 7b00ac4, squash) and all four issues closed. All 4 stories in epic #63's index are now
> done, but the epic itself stays OPEN — guardrails byte-budget revisit + repo cleanup
> (retire X3-inert/local-first premises in README/CONTEXT) are epic-scope work, not yet started.
> `/pickup` → read this file + waypoint.

## Role
Coordinator. No code in main loop. Dispatch role-agents via Agent tool (NOT Workflow — minimal fan-out).
I own: branch, push, `gh pr create`, this file. Role-agents exclude PR/tracker ops. I do NOT merge — see Decisions.

## Loop (per story, dep-order)
1. Branch off `next` FIRST, before dispatching anyone: `<type>/<n>-<slug>` (push hook requires conventional-type prefix: feat/fix/chore/refactor/docs/test/ci/build/perf/style/revert/ralph — pick by story's dominant change). Never let an agent commit straight to `next`.
2. `implementer` → code+tests, atomic commits, emits `<impl>DONE</impl>`+log
3. push + `gh pr create --base next`
4. `reviewer` → green-confirm (hook already gated; don't re-run full suite) + static spec+standards → PASS/FAIL(file:line)
5. FAIL → `refactor`(FAIL list) → back to 4. Max 2 rounds → escalate to user.
6. PASS → update PLAN status (this story row + Log) → push → **STOP, tell user the PR is ready**. Merges are human-triggered only (see Decisions) — I never `gh pr merge`.
Docs-only story → review only (no runtime surface).

## Roles / alignment (audited)
- implementer: owns mechanical QA (writes app-health tests, runs lint/test). ✓
- refactor: fix from FAIL list, behavior-preserving, `refactor:` commits. ✓
- reviewer: static audit vs AC+rules, verdict-only. Treat build-gate as fast green-confirm. ✓
- ui-qa: browser/Playwright → **N/A, agup is CLI**. Shelved.
- **No separate QA agent.** App-health = e2e test suite (`smoke.test.ts` spawns `bin/agup`, temp-dir sandbox, idempotency). Implementer writes it; hook gates it. Separate QA = rework.

## Gate
lefthook pre-commit: `format:check→lint→typecheck→test`. Never `--no-verify`. `bun run check` = full gate.
Guardrail hook `~/.claude/hooks/block-dangerous-git.sh` hard-blocks `reset --hard`, `branch -D`, `clean -f`, `checkout .`, `restore .`, force-push, push-to-main/master/develop. Don't route around it — if a fix needs one of these, ask the user to run it, or use a non-destructive equivalent (e.g. `git branch -f <name> <sha>` to repoint a branch, not `reset --hard`).

## Decisions
- **Merges are human-triggered only.** I open PRs and stop. I do NOT `gh pr merge`, ever, without being told again for that specific PR. (Supersedes an earlier "merge-on-green" authorization — revoked 2026-07-08 after an incident.)
- Branch BEFORE dispatching the implementer, every time. An incident on 2026-07-08 had commits land directly on `next` because the branch step was skipped — recovered without data loss (commits preserved via `git branch -f`), but never again.
- Sequential, story-by-story for #64 (blocks #65/#66 — same adapter seam). #65/#66 can run in parallel once #64 is merged into next.
- PLAN.md rides on current story branch; lands on `next` at each merge.
- Global `~/.claude/agents/*.md` NOT edited; adjustments go in per-dispatch brief.

## Build order (DAG)
#64 (subagents-global) → blocks #65 (hooks-global) + #66 (permissions-global), which are independent of each other and can run in parallel once #64 merges.

## Status
| # | slug | dep | state |
|---|---|---|---|
| 63 | agup-v0-3-global-only (epic) | — | published, ready |
| 64 | subagents-global | — | ✅ reviewed PASS on `feat/64-subagents-global`, pushing + PR next |
| 65 | hooks-global | 64 | ✅ merged to `next` (PR #70, squash, `ef3276e`) |
| 66 | permissions-global | 64 | ✅ reviewed PASS, PR #71 merging now |
| 69 | codex-hooks-followup | 65 | ✅ merged to `next` (PR #72, squash, `7b00ac4`), issue closed |

## Blockers
- none — #64/#65/#66/#69 all merged to `next` and closed. No unstarted *stories* remain in epic
  #63's index, but the epic itself is not done: carried-forward epic-scope work (guardrails
  byte-budget revisit, README/CONTEXT cleanup of stale local-first/X3-inert premises) hasn't
  started — see Carried notes.

## Carried notes
- Gemini's policy engine (`~/.gemini/policies/*.toml`) loads and combines ALL `.toml` files in
  that directory — agup's canonical policy content should be its own dedicated attributed file
  (e.g. `agup.toml`), not merged into anything. Workspace/project tier is non-functional upstream
  (gemini-cli #18186) — global-only is the only tier that works, which matches agup's scope.
- `codex-config.ts`'s `valueSpanLength` (bare-token regex `^[^\s#]+`) truncates multi-token scalar
  values at the first whitespace — a real risk for TOML inline arrays like
  `sandbox_workspace_write.writable_roots = ["a", "b"]`. Untested territory; #66's implementer
  must verify before relying on the surgical merge for that key.
- Global gitignore gotcha: `~/.gitignore_global` (core.excludesfile) carries a generic Python-template `lib/` rule that matches ANY directory literally named `lib` anywhere in the tree, including `src/lib/` and `tests/lib/`. This blocks plain `git add` not just on new files but on **modifications to already-tracked files** under `src/lib/` — use `git add -f` for any path under `src/lib/` or `tests/lib/`.
- Effort-set divergence across tools must fail per-target only (never silently drop) — regression-guarded by subagents-global AC4, verified in this build.

## Log
- 2026-07-08: PR #72 squash-merged to `next` at `7b00ac4` per explicit user go-ahead
  ("merge #72"). `gh pr merge --squash --delete-branch` fast-forwarded local `next` automatically
  and removed the remote+local `feat/69-codex-hooks-followup` branch. GitHub did not auto-close
  #69 (squash-merge closing-keyword auto-close only fires against the repo's *default* branch —
  this PR's base was `next`, a non-default trunk, same as #65/#66 earlier this session) — closed
  #69 manually with a merge-reference comment, matching that established pattern. Updated epic
  #63's story-index checkboxes (all 4 stories now done) but left the epic itself OPEN: its
  Carried-notes work (guardrails byte-budget revisit, README/CONTEXT cleanup) is epic-scope, not
  story-scope, and hasn't started.
- 2026-07-08: Reviewer round-1 FAIL on PR #72: single finding — AC2's nested-entry-sequence
  order-sensitivity (dedupe must NOT treat reordered nested `[[hooks.<Event>.hooks]]` entries as
  duplicates, since hooks run in listed order) was implemented correctly but untested. Dispatched
  `refactor-69`, which added exactly one test (`24f0517`
  `test(codex-config): cover hook-block nested-entry sequence sensitivity`, tests-only, +7 lines,
  zero production-code change). Test count 199→200. Pushed. Reviewer round 2: **PASS** — verified
  the new test empirically, not just re-read: temporarily mutated `canonicalizeHookBlock`
  (`codex-config.ts:246-252`) to `.sort()` the outer nested array (the exact regression the new
  test guards against), confirmed a clean test failure, reverted, confirmed working tree clean on
  the production file. `bun run check` green (200 pass). Round-1 findings for AC1/AC3/AC4/
  mechanical pass/domain-model comment still hold (production file unchanged since round 1).
  Review artifacts: `story-codex-hooks-followup.review.2026-07-08T192840Z.md` (round 1, FAIL),
  `story-codex-hooks-followup.review.2026-07-08T193524Z.md` (round 2, PASS). **PR #72 ready for
  human merge — not merged.**
- 2026-07-08: #69 implementer delivered 2 commits on `feat/69-codex-hooks-followup` (off
  `next`@9f3b519, after the story-doc commit `f5faaaf`): `1e3c8c8`
  `feat(codex-config): deliver canonical hook blocks as TOML array-of-tables` (new
  `parseHookBlocks`/`canonicalizeHookBlock`/`applyHookBlocks` path, structural dedupe: field
  order within an entry normalized, nested-entry sequence preserved since it's execution order),
  `39cdd6b` docs commit for the impl log. 6 new tests in `codex-config.test.ts` (nested-block
  delivery, multi-event, idempotency, field-reorder dedupe, foreign-array-of-tables preservation,
  hand-added-hook-block preservation); all 10 pre-existing cases pass unmodified. Independently
  re-read the full diff before pushing (not rubber-stamped): confirmed the apply path only ever
  appends — never rewrites/removes existing lines — so hand-added hook blocks can't be mangled
  regardless of provenance-detection (AC4's documented limitation: editing a canonical block's
  fields adds a new block alongside the stale one rather than replacing it — narrowing called out
  in code comments and impl log, not silently swept under). `bun run check` green (199 pass, up
  from 193) confirmed independently before push. Pushed, PR #72 opened vs `next`, reviewer
  dispatched. Impl log: `story-codex-hooks-followup.impl.2026-07-08T192337Z.md`.
- 2026-07-08: Closed issues #65 and #66 on GitHub (both had merged PRs but were left open); updated
  epic #63's story-index table and tracker checklist to reflect all three (`subagents-global`,
  `hooks-global`, `permissions-global`) as done. Wrote
  `plans/v0.3/stories/story-codex-hooks-followup.md` for #69 (no story file existed yet, unlike
  #64/#65/#66) — re-verified the `codex-config.ts` seam directly against current source
  (`parseManagedEntries` skip-flag at line 93, set 96-99, cleared 100-104; `applyEntry` scalar
  3-case logic at 140-170) rather than trusting #65's older citations. Branched
  `feat/69-codex-hooks-followup` off `next`@9f3b519, dispatching implementer next.
- 2026-07-08: PR #70 (`fix(fs): dedupe JSON array elements by deep equality, not reference`)
  squash-merged to `next` at `ef3276e`, per explicit user go-ahead. Resolving the resulting
  `feat/66-permissions-global` vs `next` conflict — confined entirely to `PLAN.md`'s own
  Status/Blockers/Log sections (both branches updated them independently since diverging); no
  code file conflicts (`src/`, `tests/` merge clean).
- 2026-07-08: Reviewer PASS on PR #71 (4 commits vs `next`@f506a66). Independently re-verified, not
  rubber-stamped: hand-traced `arraySpanLength` (`codex-config.ts:44-67`) against multi-element
  arrays, comma-inside-quoted-string, nested arrays, empty arrays — all correct, shares the
  scalar path's trailer-preservation; confirmed zero special-casing of Codex key names anywhere in
  `src/` and no canonical-config templates/seed command exist, validating the "no fake canonical-
  key commit" scope decision; confirmed `materializeGlobalPolicy` wired into `syncAgent` with
  correct null/absent-source no-ops, manifest recording, dry-run safety. `bun run check` green (191
  pass). One completeness nit (no dedicated array-value comment-preservation test, though the code
  path is shared/proven via scalars) and one out-of-band doc-sequencing note (see Blockers) — verdict
  unaffected by both. Review artifact: `story-permissions-global.review.2026-07-08T183624Z.md`.
  PR #71 ready for human merge — not merged.
- 2026-07-08: #66 implementer delivered 4 commits on `feat/66-permissions-global` (off
  `next`@f506a66) in an isolated worktree: `5271489` `fix(codex-config): bracket-match inline TOML
  arrays in valueSpanLength` (fixes a real truncation bug found for `sandbox_workspace_write.
  writable_roots`), `947c403` `feat(adapter): add global policy source/target fields to
  AgentAdapter`, `3fbdfaa` `feat(sync): materialize the Gemini global policy file verbatim`
  (net-new `~/.gemini/policies/agup.toml` writer, no merge — matches Gemini's native
  load-and-combine-all-`.toml`-files semantics), plus impl log
  `story-permissions-global.impl.2026-07-08T182442Z.md`. Deliberately did not add fake "Codex
  canonical key content" commits since `~/.config/agents` isn't part of this repo's git history —
  `mergeCodexConfig` is already fully generic over any key the canonical source declares.
  `bun run check` green (191 pass) confirmed independently before push. Pushed, PR #71 opened vs
  `next`, reviewer dispatched (isolated worktree).
- 2026-07-08: #64 PR #68 squash-merged to `next` at f506a66. Branched `feat/65-hooks-global` off
  the merge tip.
- 2026-07-08: Resolved #65's unresolved question via docs: curled
  `developers.openai.com/codex/config-advanced.md` — Codex `[hooks]` is TOML array-of-tables
  (`[[hooks.PreToolUse]]` nesting `[[hooks.PreToolUse.hooks]]`), and `codex-config.ts:60-63`
  confirms `mergeCodexConfig` skips `[[...]]` by design. User chose (AskUserQuestion) to narrow
  #65 to Claude/Gemini and file Codex hook delivery as a separate follow-up rather than expand
  this story. Filed issue #69, synced story file + issue #65 body, cross-linked via comment.
- 2026-07-08: Resolved all 4 of #66's unresolved questions via docs before dispatch: Gemini policy
  engine (`geminicli.com/docs/reference/policy-engine`) confirmed `[[rule]]` schema at
  `~/.gemini/policies/*.toml`, multi-file combine — meaning the writer is a verbatim per-file drop
  (`materializeGlobalSubagents` pattern), not a merge. Codex `approval_policy`/`sandbox_mode`/
  `sandbox_workspace_write.*` confirmed as real scalar/table keys in `config-reference.md`,
  compatible with the existing surgical merge (flagged one risk: inline-array truncation in
  `codex-config.ts`'s value-span parser for `writable_roots`, for the implementer to verify).
  Epic main-scenario framing confirmed consistent (permissions is a per-artifact edit, not a
  single shared artifact like subagents). Synced story file + issue #66 body.
- 2026-07-08: Prior local-first epic (#41, stories #42-#52) fully closed/superseded; re-leveled to global-only epic #63 + stories #64/#65/#66 (PR #67 merged to next at 4cfa435).
- 2026-07-08: Dispatched implementer for #64 directly on `next` (mistake — skipped the branch-first step). Implementer delivered 3 commits (bceb493 feat wiring, b4e4018 chore delete local-delivery, 0838978 docs stale-comment/readme fix), `bun run check` green (174 pass) throughout. Caught before push: created `feat/64-subagents-global` off the tip, reset local `next` back to `origin/next` (4cfa435). A user-run reset briefly orphaned the feature branch too (pointed it back to 4cfa435); recovered via `git branch -f feat/64-subagents-global 0838978` — no data lost, commit objects were never gc'd. Revoked standing merge-on-green authorization in response.
- 2026-07-08: Reviewer PASS on `feat/64-subagents-global` (4 commits vs `next`@4cfa435). All 4 ACs independently re-verified, not rubber-stamped: AC2 Codex key set checked against `strings -a` on the actually-installed `/opt/homebrew/bin/codex` 0.142.5 binary; AC4 cross-adapter effort-isolation regression test confirmed present (`tests/lib/sync-global-subagents.test.ts`); AC3's 7 dead-reference greps re-run, zero hits; AC1 byte-identical assertion confirmed exact-equality not substring. `bun run check` green (174 pass). Scope-creep check clean on commits 0838978/4f8d8eb. Review artifact: `plans/v0.3/stories/story-subagents-global.review.2026-07-08T174045Z.md`. Next: push branch, `gh pr create --base next`, then stop for human merge.

## Loop mechanics learned (for pickup)
- Branch off `next` BEFORE dispatching the implementer. Not after. No exceptions.
- Verify diff completeness with `git ls-files` — global gitignore's `lib/` rule silently blocks `git add` under `src/lib/`/`tests/lib/` for both new AND modified files; use `-f`.
- Never `git reset --hard` — the guardrail hook blocks it outright. To repoint a branch safely, use `git branch -f <branch> <sha>`.
- Reviewer catches real defects (not rubber-stamp) — historically found legit FAILs in prior rounds (behavioral → implementer, hygiene/lint → refactor).
- Don't push directly to `next` (RC-release workflow risk) — always via story branch + PR.
