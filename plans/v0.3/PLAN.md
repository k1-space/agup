# PLAN.md — orchestrator control (v0.3). For me, not humans.

> **PIVOT 2026-07-08 — v0.3 is now GLOBAL-ONLY. Local-first DROPPED.** X3 "Codex local inert" + D6 read-scope both refuted (docs + K1 live test). All 3 CLIs load global subagents (`~/.claude/agents/`, `~/.codex/agents/`, `~/.gemini/agents/`). See rewritten epic + [[project-agent-loading-ground-truth]]. Read-scope = v0.4 concern, deferred. Merged #43/#45 (local) must be REWORKED to global; `--local` machinery deleted.

## Role
Coordinator. No code in main loop. Dispatch role-agents via Agent tool (NOT Workflow — minimal fan-out).
I own: branch, push, `gh pr create`, `gh pr merge`, this file. Role-agents exclude PR/tracker ops.

## Loop (per story, dep-order)
1. branch off `next`: `<type>/<n>-<slug>` (push hook requires conventional-type prefix: feat/fix/chore/refactor/docs/test/ci/build/perf/style/revert/ralph — pick by story's dominant change)
2. `implementer` → code+tests, atomic commits, emits `<impl>DONE</impl>`+log
3. push + `gh pr create --base next`
4. `reviewer` → green-confirm (hook already gated; don't re-run full suite) + static spec+standards → PASS/FAIL(file:line)
5. FAIL → `refactor`(FAIL list) → back to 4. Max 2 rounds → escalate to user.
6. PASS → I update PLAN status (this story row + Log) as **final commit in the PR** → push → `gh pr merge --squash --delete-branch` → `gh issue close <n>` → next story. I merge (user doesn't review PRs here). Never push directly to next/main.
Docs-only story → review only (no runtime surface).

## Roles / alignment (audited)
- implementer: owns mechanical QA (writes app-health tests, runs lint/test). ✓
- refactor: fix from FAIL list, behavior-preserving, `refactor:` commits. ✓
- reviewer: static audit vs AC+rules, verdict-only. Treat build-gate as fast green-confirm. ✓
- ui-qa: browser/Playwright → **N/A, agup is CLI**. Shelved.
- **No separate QA agent.** App-health = e2e test suite (`smoke.test.ts` spawns `bin/agup`, temp-dir sandbox, idempotency). Implementer writes it; hook gates it. Separate QA = rework.

## Gate
lefthook pre-commit: `format:check→lint→typecheck→test`. Never `--no-verify`. `bun run check` = full gate.

## Decisions
- MERGE-ON-GREEN AUTHORIZED (user, re-confirmed 2026-07-08: "you merge the PRs, I don't review"). I `gh pr merge` on green. Refinement: my PLAN-status commit is the PR's final commit. Never push directly to next/main.
- Sequential, story-by-story. No parallel worktrees (independents touch same sync code → conflicts).
- PLAN.md rides on current story branch; lands on `next` at each merge → next branch inherits it (sequential merge keeps it consistent).
- Global `~/.claude/agents/*.md` NOT edited; adjustments go in per-dispatch brief.

## Build order (DAG) — GLOBAL-ONLY
Done+global: #42,#44,#46,#47,#48. Pivot rework: R1 claude-global → R2 gemini-global → R3 remove-`--local`. Then R4 subagent-validity-warning, #51(opt), #52(last, big cleanup).

## Status
| # | slug | dep | state |
|---|---|---|---|
| 42 | subagent-vocabulary-canonical-dir | — | ✅ merged PR#54 `9620ff4` |
| 43 | subagent-claude-**local** | 42 | ⚠ merged PR#55 — LOCAL, must rework→global (R1) |
| 44 | subagent-codex-toml-global | 42 | ✅ merged PR#57 `70c4190` (already global) |
| 45 | subagent-gemini-strict-**local** | 42 | ⚠ merged PR#56 — LOCAL, must rework→global (R2) |
| 46 | guardrails-silent-defeat-warnings | — | ✅ merged PR#58 `0f993e3` (per-file→combined wording: #52) |
| 47 | settings-gemini-global | — | ✅ merged PR#59 `b60cf61` |
| 48 | settings-codex-toml-global | — | ✅ merged PR#60 `b3976ff` |
| R1 | subagent-claude-**global** | — | 🔨 NEXT — move `.claude/agents`→`~/.claude/agents` |
| R2 | subagent-gemini-strict-**global** | R1 | todo — move `.gemini/agents`→`~/.gemini/agents` |
| R3 | remove-local-delivery | R1,R2 | todo — delete `--local`, syncLocal, sync-local.ts, local manifest, git-exclude, local rules |
| R4 | subagent-validity-warning | R2 | todo — warn on tool-invalid subagent (ex #50 disclaimer, reroute dropped) |
| 51 | instruction-reference-switch | — | todo (optional) |
| 52 | stale-knowledge-cleanup | all | todo (last, expanded: retire local-first+X3+per-file lang) |

Dropped: #49 local-delivery-model, #50 disclaimer-output (reroute basis gone).

## Blockers
- ~~#44 schema~~ CLEARED 2026-07-08: codex 0.142.5 `~/.codex/agents/*.toml` real schema = `name` · `description` · `model_reasoning_effort` (values incl. `high`; confirm full accepted set for validation) · `developer_instructions` (triple-quoted). Research prediction correct.
  - #44 anomaly RESOLVED: `git log -S developer_instructions --all` empty → agup never generated Codex TOMLs; existing `~/.codex/agents/*.toml` are external/manual. #44 is greenfield. Those files = FORMAT ORACLE for output shape.
  - #44 is GLOBAL (`agup sync`→`~/.codex/agents/`, homeDir), NOT the local `subagentsTargetDir(projectRoot)` seam. Follow sync.ts settings deep-merge precedent. Introduces the shared per-target effort validator #43 deferred.
- #45 carried silent-defeat: description-less canonical subagent → Gemini-invalid file (silent). Feed into #46 guardrails / #50 disclaimer.
- #49: Claude/Gemini workspace-discovery probe — only Codex negative confirmed. Drop+disclaim if no-load. Auth-walled (Claude keychain/Gemini free-tier). Needs user interactive verify when reached.

## Carried notes
- #43 review N1-N4 (non-blocking): N1 test `sync-local-subagents.test.ts:113` name overpromises + dups registry test; N2 `commands/sync.ts:68` "N rules synced" count now includes subagents (masked while base/subagents empty; #49 rewrites output); N3 `collectRulePaths` rule-flavored name reused for subagents; N4 PLAN.md-commit vs never-commit-plans (repo convention wins). Fold into #44/#45/#49 when those touch the code.
- #43 seam forward-risk for #49: local manifest at `<projectRoot>/.claude/managed-files.json` — not git-excluded, stores absolute paths. #49 owns gitignore+prune.

## Log
- 2026-07-08: **PIVOT to global-only.** K1 disproved X3 (Codex local works — official docs + live) and Gemini-local (loads `.gemini/agents`, #45 transform needed). Root cause: prior session `1836e78bf8a3` canonized false-negative probes; I inherited without re-check. Method fix: curl raw `.md` docs (not WebSearch/probe). D6 read-scope = v0.4, deferred. Epic+PRD rewritten global-only. Memory corrected (3 files + method ref). New plan: R1 claude-global, R2 gemini-global, R3 remove-local, R4 validity-warn.
- 2026-07-08: loop started. #42 impl `9ac923f`.
- 2026-07-08: #42 PASS (review clean, all 3 AC) → squash-merged PR#54 `9620ff4` → issue closed. Branch prefix must be conventional-type (push hook), not `story/`. → #43 (tracer, adapter seam).
- 2026-07-08: #43 PASS (all 3 AC proven at syncLocal boundary, seam correct) → squash-merged PR#55 `5c5c1c9` → closed. Probed codex install → #44 schema verified, blocker cleared. Ordered #45 before #44 (critical path to #49). → #45.
- 2026-07-08: #45 PASS (5 scrutiny pts cleared, allowlist-intersection strip) → merged PR#56 `28feae7` → closed. → #44.
- 2026-07-08: #48 — 2 feat commits (hand-rolled format-preserving TOML editor `codex-config.ts` + adapter seam `settingsMerge` routing JSON-vs-TOML; extracted `mergeJsonSettings`). `(tablePath,key)` addressing, 3 cases (in-place replace/append-in-table/append-header@EOF), never re-serialize. Review PASS first round: Claude/Gemini regression clean (byte-identical, only delta = empty-existing JSON no longer throws = more lenient), byte-preservation verified, empty-target-no-newline judged AC-acceptable + idempotent. Seam note: `settingsMerge` now REQUIRED on all 3 adapters (all carry settings). → merged PR#60.
- 2026-07-08: #47 — 1 feat commit, adapter-wiring only (`GEMINI_ADAPTER.settingsSource`/`Target` `null`→paths; generic merge path unblocked). Review PASS first round (AC1 negative held: sync-local writes rules+subagents only, no `.gemini/settings.json`). → merged PR#59.
- 2026-07-08: #46 — 2 feat commits (byte-budget + override-shadow warnings; codex-only via optional `syncWarnings` adapter hook, `SyncResult.warnings[]`). Review FAIL#1: dead `existsSync` import (lint warn) + non-hermetic override tests reading ambient CODEX_HOME → refactor (env set/restore via Symbol.dispose + pinned 29491/29490 boundary tests). Re-review PASS (8 pass, 0 warn). → merging PR#58.
- 2026-07-08: #44 — 3-commit impl (effort validator + codex TOML transform + global wiring). Review FAIL#1: `escapeBasic` didn't escape newlines/control chars → invalid TOML on multi-line description → implementer fix `40f7630` (test-first). Re-review FAIL#2: fix added new `no-control-regex` oxlint warning → refactor `167cc55` (documented suppression). Verified clean (0 warn, 186 pass) → merged PR#57 `70c4190` → closed. **Subagent trio COMPLETE.** PAUSED for context reset.

## Loop mechanics learned (for pickup)
- Per story: branch `<type>/<n>-<slug>` off next → implementer (bg or fg) → verify diff completeness (`git ls-files` — **global gitignore ignores `lib/`, new src/lib+tests/lib files need `git add -f`**) → push → `gh pr create --base next` → reviewer → refactor/implementer on FAIL → merge `gh pr merge <pr> --squash --delete-branch` → `gh issue close <n>` (won't auto-close: merged to next, not default main) → `git switch next && git pull`.
- Reviewer catches real defects (not rubber-stamp): #44 had 2 legit FAILs. Behavioral bug→implementer; hygiene/lint→refactor.
- Don't push directly to `next` (RC-release workflow risk) — orchestrator PLAN commits ride into the next story's PR.
