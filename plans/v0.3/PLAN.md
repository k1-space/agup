# PLAN.md — orchestrator control (v0.3). For me, not humans.

> #64 (subagents-global) REVIEWED PASS on `feat/64-subagents-global` (4 commits). Pushing + opening PR next, then STOP for human merge (see Decisions). `/pickup` → read this file + waypoint.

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
| 65 | hooks-global | 64 | ✅ reviewed PASS, PR #70 open vs `next`, awaiting human merge |
| 66 | permissions-global | 64 | ✅ reviewed PASS, PR #71 open vs `next`, awaiting human merge |

## Blockers
- none — #64 merged; #65 and #66 both reviewed PASS, both awaiting human merge.
- Merge-order note: #65's PR carries a doc-only edit to `story-permissions-global.md` (resolves
  its "Unresolved questions" → "Resolved questions"); #66's branch/PR doesn't have that commit
  (branched from `next` before it existed) but the reviewer independently confirmed #66's actual
  code matches what that resolution says. No code conflict either way, but merge #65 first for
  doc consistency in `next`.

## Carried notes
- Global gitignore gotcha: `~/.gitignore_global` (core.excludesfile) carries a generic Python-template `lib/` rule that matches ANY directory literally named `lib` anywhere in the tree, including `src/lib/` and `tests/lib/`. This blocks plain `git add` not just on new files but on **modifications to already-tracked files** under `src/lib/` — use `git add -f` for any path under `src/lib/` or `tests/lib/`.
- Effort-set divergence across tools must fail per-target only (never silently drop) — regression-guarded by subagents-global AC4, verified in this build.

## Log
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
- 2026-07-08: Prior local-first epic (#41, stories #42-#52) fully closed/superseded; re-leveled to global-only epic #63 + stories #64/#65/#66 (PR #67 merged to next at 4cfa435).
- 2026-07-08: Dispatched implementer for #64 directly on `next` (mistake — skipped the branch-first step). Implementer delivered 3 commits (bceb493 feat wiring, b4e4018 chore delete local-delivery, 0838978 docs stale-comment/readme fix), `bun run check` green (174 pass) throughout. Caught before push: created `feat/64-subagents-global` off the tip, reset local `next` back to `origin/next` (4cfa435). A user-run reset briefly orphaned the feature branch too (pointed it back to 4cfa435); recovered via `git branch -f feat/64-subagents-global 0838978` — no data lost, commit objects were never gc'd. Revoked standing merge-on-green authorization in response.
- 2026-07-08: Reviewer PASS on `feat/64-subagents-global` (4 commits vs `next`@4cfa435). All 4 ACs independently re-verified, not rubber-stamped: AC2 Codex key set checked against `strings -a` on the actually-installed `/opt/homebrew/bin/codex` 0.142.5 binary; AC4 cross-adapter effort-isolation regression test confirmed present (`tests/lib/sync-global-subagents.test.ts`); AC3's 7 dead-reference greps re-run, zero hits; AC1 byte-identical assertion confirmed exact-equality not substring. `bun run check` green (174 pass). Scope-creep check clean on commits 0838978/4f8d8eb. Review artifact: `plans/v0.3/stories/story-subagents-global.review.2026-07-08T174045Z.md`. Next: push branch, `gh pr create --base next`, then stop for human merge.

## Loop mechanics learned (for pickup)
- Branch off `next` BEFORE dispatching the implementer. Not after. No exceptions.
- Verify diff completeness with `git ls-files` — global gitignore's `lib/` rule silently blocks `git add` under `src/lib/`/`tests/lib/` for both new AND modified files; use `-f`.
- Never `git reset --hard` — the guardrail hook blocks it outright. To repoint a branch safely, use `git branch -f <branch> <sha>`.
- Reviewer catches real defects (not rubber-stamp) — historically found legit FAILs in prior rounds (behavioral → implementer, hygiene/lint → refactor).
- Don't push directly to `next` (RC-release workflow risk) — always via story branch + PR.
