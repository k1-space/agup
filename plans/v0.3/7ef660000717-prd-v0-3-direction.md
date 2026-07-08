---
session: 9be35545-cdb3-449b-80d7-7ef660000717
skill: prd
timestamp: 2026-07-07T08:15:00Z
status: direction-locked, verification-complete (see 021eb422b5fd-verification-report.md)
inputs:
  - 4a0a9caf1c79-research-agup-v0-3-realign.md
  - 4a0a9caf1c79-research-addendum-restored.md
  - ../stories/story-agup-agents-sync.md (GH #31)
next: verify assumptions (see 7ef660000717-plan-verify-agent-surfaces.md) → full PRD → grill → stories
---

# agup v0.3 — PRD direction snapshot

## Decisions locked (this session)

| # | Decision | Rationale |
|---|---|---|
| D1 | Goal = full agent-surface parity: instructions, rules, settings, subagents — realigned to 2026-07 tool reality | agents sync is headline; realignment is foundation |
| D2 | Audience = K1 personal infra; pragmatic cuts allowed | repo public but optimizes for own workflow |
| D3 | Architecture: keep compose→cache→symlink per agent. Shared-AGENTS.md + shims REJECTED | pipeline IS the product (automate heavy lifting). Shims asymmetric anyway: Codex resolves no imports → would need composed variant regardless. Claude has no native AGENTS.md support (issue #6235 open) |
| D4 | Settings: full parity — Gemini `settings.json` + Codex `config.toml` managed like Claude's deep-merge | ✅ VERIFIED SAFE (X5/G4): Codex does surgical format-preserving TOML edits + tolerates unknown keys; Gemini deep-merges via comment-json, retains unknown keys. ⚠ cleared. Residual = *implementation* only: zero-dep TOML editor must be format-preserving/append-only; emit Gemini 2-space |
| D5 | Memory surface (`~/.claude/agent-memory/`): deferred, watched | runtime state, not materialized config |
| D6 | `sync --local` re-founded: from Claude-bug workaround → uniform project-scoped sync contract. v0.3 local scope = rules ×3 + subagents ×**2** | ✅ H2 tested (C1/report): user-level rules have NO path-scoping on any tool → project-scoped delivery still justified (premise reframed: absent, not "broken"). "No Codex/Gemini equivalent" = stale (both have project instruction files). Carriers: Claude `.claude/rules/` (auto-loads, proven live), Codex `AGENTS.md`, Gemini `GEMINI.md`. **Codex project subagents INERT (X3) → dropped from local scope** |
| D7 | Guardrails are a feature: sync warns when tool-side mechanism silently defeats it | ✅ VERIFIED with teeth: (X1) `AGENTS.override.md` FULLY REPLACES symlinked AGENTS.md (not merge); (X2) `project_doc_max_bytes` = 32768 B PER-FILE, truncation SILENT. Warns: override-shadow + per-file byte-budget |
| D8 | Vocabulary: ADR 0002 "agent" = target CLI. New feature syncs **subagents** — term must be settled in PRD before story #31 wording spreads | collision found via Technical Context |

## Product-level acceptance (end of v0.3)

1. Zero hand-maintained tool-config files across the 3 agents for covered surfaces.
2. Edit one canonical file → all agents correct, native-format, global AND per-project. Idempotent, manifest-tracked, dry-run visible.
3. Sync never silently loses/shadows content — every such condition warns.
4. Every research unknown closed by observed behavior, recorded verdict (no assumption ships).

## Out of scope

Shared-AGENTS.md architecture; skills/hooks/commands/MCP/memory sync; cursor/opencode adapters; settings-local.

## Objectives → likely slices

- O1 subagent sync global (story #31 — amend Gemini format premise: md+YAML reduced field subset, NOT name+description-only)
- O2 adapter realignment (Gemini format/imports, Claude frontmatter pass-through scope, premises cleanup)
- O3 guardrails (Codex budget warn, override-shadow warn)
- O4 settings parity (Gemini; Codex pending D4 grill)
- O5 local sync re-founding (rules+subagents × 3 agents, H2-gated design)
- O6 stale-knowledge cleanup (code comments/docs/vault note 26-04-17)

## Key findings feeding this (beyond research artifact — see addendum)

- Codex `~/.codex/AGENTS.override.md` beats symlinked `AGENTS.md` — live shipped-code risk (X4).
- "Only Claude has JSON settings" premise dead: Gemini `settings.json`, Codex `config.toml`.
- Gemini strictness + Codex "exact match" were medium-confidence, not fact.
- AGENTS.md support: Codex native, Gemini opt-in (`context.fileName`), Claude none (@import workaround only).
- Adapter seam ready: `AgentAdapter` path-fns nullable per surface (src/lib/adapter.ts); settings merge exists for Claude (src/lib/sync.ts:122-138, deepMergeJson src/lib/fs.ts:46).

## Resolved by verification (021eb422b5fd-verification-report.md)

- H2 → REFUTED for glob-scoping (no path-scoping any tool); Claude project `.claude/rules/` DOES auto-load (always-on). Local rules justified via project-scoped delivery.
- Claude subagent: unknown keys ignored (C2); `effort` validated {low,med,high,xhigh,max,int}, per-subagent SHIPPED (C3, #31536 closed).
- Gemini: STRICT — unknown key/wrong type/invalid tool/missing description → whole-agent reject (G1); `context.fileName` global + additive (G3); @import parity, no friction (G2).
- Codex: 32768 B PER-FILE silent (X2); subagents personal-only + invocable, project dir inert, no #18823 repro (X3); config.toml surgical/safe (X5).
- Codex TOML settings → SAFE to manage (D4 cleared); no read-only fallback needed.

## Still open (do not block PRD)

- Term for canonical subagent defs + dir name (`base/agents/` holds subagents — rename?). — user/PRD decision.
- Deferred probes (auth-blocked, low stakes): Claude C4 body→system-prompt, C5 max import depth, Gemini model turns (dead free-tier), user-scope `~/.claude/rules/` auto-load.
