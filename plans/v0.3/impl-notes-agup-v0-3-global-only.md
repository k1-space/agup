---
attachment-of: plans/v0.3/epic-agup-v0-3-global-only.md
kind: implementation-detail
status: draft
---

# Implementation notes — agup v0.3 global-only

Delivery/engineering detail behind the epic + PRD. Not product scope. Current-state, migration
off the earlier local-first build, code map, known gaps.

## Why the delta from the current build
Merged `next` was local-first, resting on two prior-session probe claims — both refuted by
official docs + K1 hands-on:
- "Codex `.codex/agents/` inert" — false; Codex loads global + local TOML.
- "only a workspace carrier is readable by every subagent" — a v0.4 sandbox concern, not a
  delivery constraint. All three tools discover subagents from a global user dir.

→ delivery is global-only; local machinery is removed as an intermediate cleanup, not a product
feature.

## Global paths per surface
| surface | Claude | Codex | Gemini |
|---|---|---|---|
| instructions | `~/.claude/CLAUDE.md` | `~/.codex/AGENTS.md` | `~/.gemini/GEMINI.md` |
| rules | `~/.claude/rules/*.md` | fold into AGENTS.md | fold into GEMINI.md |
| settings | `~/.claude/settings.json` | `~/.codex/config.toml` | `~/.gemini/settings.json` |
| subagents | `~/.claude/agents/*.md` | `~/.codex/agents/*.toml` | `~/.gemini/agents/*.md` |
| hooks | in settings.json | inline `[hooks]` in config.toml | in settings.json |
| permissions | in settings.json | in config.toml | + `~/.gemini/policies/*.toml` |

Rules are first-class only on Claude; Codex/Gemini compose them into the main instruction file
(existing v0.2 compose). Hooks/permissions are per-agent settings content, not cross-agent
canonical — they ride the existing per-agent settings.json/config.toml merge; only new file
target is Gemini `policies/*.toml`. Subagents ARE cross-agent canonical (`base/subagents/*.md`).

## Merged state (keep / revert)
#42 vocab (keep) · #43 Claude-LOCAL subagents (revert) · #44 Codex-global subagents (keep,
verify keys) · #45 Gemini-LOCAL subagents (revert local half, keep transform) · #46 guardrails
(keep, byte-budget fix) · #47 gemini settings (keep) · #48 codex config (keep).

## The global-subagent mechanism already exists
`adapter.ts:39-42` (`globalSubagentsDir` + `globalSubagentFile`) and `sync.ts:140`
(`materializeGlobalSubagents`, loops ALL adapters) — Codex delivers globally through it today.
Claude/Gemini go global = add those two fns (Claude verbatim, Gemini via retained
`transformGeminiSubagent`) + delete the local half.

## Cleanup checklist (below-epic hygiene)
- Delete `sync-local.ts`, `git-exclude.ts`, `--local`/`--project` flags (`commands/sync.ts`,
  `cli.ts`), adapter `subagentsTargetDir`/`transformSubagent` fields (`adapter.ts:30-35,60,76,
  97-98`), tests `sync-local*.test.ts`, `git-exclude.test.ts`.
- **Surgical removal**, not literal `git revert` — #45 entangled the reusable transform with
  local delivery; a pure revert drops the transform.
- Retire refuted premises in repo (grep-verifiable): X3-inert, local-first,
  read-scope-requires-local, path-scoping "broken". README/CONTEXT to global-only.
- Drop old disclaimer-output — no inert surface remains.
- Delete orphaned local story files under `plans/v0.3/stories/` (open: confirm which).

## Known gaps / decisions for the build
- **Hook array merge:** `deepMergeJson` (`fs.ts:52-57`) dedupes arrays by primitive `includes`,
  so hook OBJECTS accumulate on re-merge → breaks idempotency. Needs structural dedupe.
- **Codex byte-budget:** two official pages contradict (combined-chain vs per-file). Assume
  stricter (combined) in the #46 guardrail; confirm against installed build.
- **Codex subagent TOML keys:** `developer_instructions` / `model_reasoning_effort` /
  `mcp_servers` (no `effort`/`mcp`). Verify #44 against installed `codex` before relying on it.
- **Gemini unknown-key rejection:** confirmed by the #45 transform test, not doc prose.
  Stripping to allowlist is safe regardless.
- **Effort per-target validation:** reuse `effort.ts`; a value out-of-set for a target errors
  that target only, non-zero exit, other targets still sync.

## Build order
`subagents-global` first (folds in the local-machinery removal + Claude/Gemini global fns) →
`hooks-global` + `permissions-global` (parallel) → `guardrails` byte-budget fix → repo cleanup.
Gate: `bun run check`. K1 merges PRs (never auto-merge).
