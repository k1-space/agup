# PLAN.md — orchestrator control (v0.3). For me, not humans.

> #64 merged to `next` (PR #68, squash, f506a66). #65 scope narrowed to Claude/Gemini (Codex hook
> delivery split to follow-up #69); #66's 4 unresolved questions resolved via doc verification.
> Dispatching implementers for #65 (this dir) and #66 (worktree) in parallel. `/pickup` → read
> this file + waypoint.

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
| 65 | hooks-global | 64 | dispatching implementer (scope narrowed: Claude/Gemini only) |
| 66 | permissions-global | 64 | dispatching implementer (worktree) |
| 69 | codex-hooks-followup | 65 | todo, filed, not started |

## Blockers
- none — #64 merged; #65/#66 unresolved questions settled via doc verification, both dispatching now.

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
