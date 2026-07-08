# PLAN.md — orchestrator control (v0.3). For me, not humans.

## Role
Coordinator. No code in main loop. Dispatch role-agents via Agent tool (NOT Workflow — minimal fan-out).
I own: branch, push, `gh pr create`, `gh pr merge`, this file. Role-agents exclude PR/tracker ops.

## Loop (per story, dep-order)
1. branch off `next`: `<type>/<n>-<slug>` (push hook requires conventional-type prefix: feat/fix/chore/refactor/docs/test/ci/build/perf/style/revert/ralph — pick by story's dominant change)
2. `implementer` → code+tests, atomic commits, emits `<impl>DONE</impl>`+log
3. push + `gh pr create --base next`
4. `reviewer` → green-confirm (hook already gated; don't re-run full suite) + static spec+standards → PASS/FAIL(file:line)
5. FAIL → `refactor`(FAIL list) → back to 4. Max 2 rounds → escalate to user.
6. PASS → `gh pr merge` → delete branch → next story.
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
- MERGE-ON-GREEN AUTHORIZED for this loop (user, explicit; overrides never-merge memory). Scope: v0.3 loop only.
- Sequential, story-by-story. No parallel worktrees (independents touch same sync code → conflicts).
- PLAN.md rides on current story branch; lands on `next` at each merge → next branch inherits it (sequential merge keeps it consistent).
- Global `~/.claude/agents/*.md` NOT edited; adjustments go in per-dispatch brief.

## Build order (DAG)
Critical path: #42→#43→#45→#49→#50. Off-spine: #44(after#43), #46/#47/#48(indep), #51(opt), #52(last).

## Status
| # | slug | dep | state |
|---|---|---|---|
| 42 | subagent-vocabulary-canonical-dir | — | ✅ merged PR#54 `9620ff4`, issue closed |
| 43 | subagent-claude-local | 42 | ✅ merged PR#55 `5c5c1c9`, seam established |
| 44 | subagent-codex-toml-global | 42,43 | 🔨 impl running (feat/44) — GLOBAL path |
| 45 | subagent-gemini-strict-local | 42,43 | ✅ merged PR#56 `28feae7`, closed |
| 46 | guardrails-silent-defeat-warnings | — | todo |
| 47 | settings-gemini-global | — | todo |
| 48 | settings-codex-toml-global | — | todo (hidden lift) |
| 49 | local-delivery-model | 43,45 | todo ⚠discovery probe |
| 50 | disclaimer-output | 49,46 | todo |
| 51 | instruction-reference-switch | — | todo (optional) |
| 52 | stale-knowledge-cleanup | — | todo (last) |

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
- 2026-07-08: loop started. #42 impl `9ac923f`.
- 2026-07-08: #42 PASS (review clean, all 3 AC) → squash-merged PR#54 `9620ff4` → issue closed. Branch prefix must be conventional-type (push hook), not `story/`. → #43 (tracer, adapter seam).
- 2026-07-08: #43 PASS (all 3 AC proven at syncLocal boundary, seam correct) → squash-merged PR#55 `5c5c1c9` → closed. Probed codex install → #44 schema verified, blocker cleared. Ordered #45 before #44 (critical path to #49). → #45.
