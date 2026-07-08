---
slug: agup-v0-3-agent-surface-parity
status: ready
blocked_by: []
blocks: []
related: []
migration: none
tracker_ids: {github: 41}
---

# agup v0.3 — Agent-Surface Parity + Local-First Delivery

## Problem
`agup` syncs one canonical source into Claude, Codex, and Gemini — but subagents
are unmanaged: each tool's agent dir holds static hand-materialized copies with no
regeneration path (`grep -rni subagent src/` → 0 hits), so changing one subagent
means hand-editing every tool's dir in every tool's format. Meanwhile several v0.2
adapter premises have drifted against 2026-07 reality (Gemini's strict Zod schema,
Codex's silent 32 KiB truncation, both tools' settings files), and sync can still
silently lose or drop content (Codex override-shadow, byte-budget truncation,
tool-inert surfaces that ship files which never load). A successful-looking sync
can leave an agent misconfigured with zero operator signal.

## Outcome / Definition of Done
- **Zero hand-maintained tool-config files** across covered surfaces (instructions,
  rules, settings, subagents) × 3 agents: after the first v0.3 sync adopts them,
  every covered file in a target dir is agup-managed or explicitly foreign-and-untouched.
- **One canonical edit → two commands propagate everywhere:** editing one
  `base/subagents/*.md` and running `agup sync` + `agup sync --local` reflects the
  change in every deliverable tool's agent file in native format.
- **Idempotent:** an unchanged source re-run reports `changed: 0` on every surface
  (excludes Gemini's own deprecated-key self-migration).
- **No silent loss or skip:** every known silent-defeat condition warns, and every
  unsupported / inert / rerouted surface emits a per-agent disclaimer — in normal
  and `--dry-run` output.
- `bun run check` green (format, lint incl. no-`as`, typecheck, tests).

## Use-Case Narrative
<!-- The epic owns this. Stories link up via use_case_ref; they never copy it. -->
- **Actor:** K1, the operator maintaining one canonical agent-config source for Claude, Codex, Gemini.
- **Goal:** edit one canonical artifact and have every covered config surface of all three CLIs — including subagents — regenerate in native format, with no hand-maintained per-tool file left behind and a clear signal wherever a surface can't be delivered.
- **Preconditions:** canonical source at `$AGENTS_HOME` (`base/{instructions,rules,subagents}`, per-agent instructions/settings); `agup` installed; the three CLIs installed.
- **Main scenario:**
  1. Operator edits a canonical artifact — a subagent, a rule, or a setting — in `$AGENTS_HOME`.
  2. Runs `agup sync`: global surfaces regenerate — main structure + settings (all three) + Codex subagents → `~/.codex/agents/*.toml`.
  3. Runs `agup sync --local` in a project: workspace surfaces regenerate — rules into all three carriers (`.claude/rules/`, `AGENTS.md`, `GEMINI.md`) + subagents into Claude `.claude/agents/` and Gemini `.gemini/agents/`.
  4. A subagent spawned in any of the three tools reads the delivered rules by reference — the workspace-local carrier is the one readable by all three.
  5. Each run warns on any silent-defeat condition and emits a per-agent disclaimer for every surface it processes that is unsupported, inert, or routed to the other scope.
- **Variations / extensions:**
  - **Adoption (V1):** a stale hand-materialized file at a managed name is overwritten to generated content; foreign files (no canonical counterpart) are untouched — no `--force` needed for regular files.
  - **Divergent effort (V2):** a value valid for one target but out-of-set for another fails only that target with a clear message and non-zero exit, while other targets still sync.
  - **Selector (V3):** `--agent` narrows the set; a capability gate auto-skips a selected agent's unsupported surfaces and feeds the skip into the disclaimer.
  - **Gemini strictness (V4):** canonical keys outside Gemini's allowlist are stripped so the agent still loads instead of being whole-rejected.

## Story Index
<!-- Slices only — each authored later via /write-story. Each sets parent: agup-v0-3-agent-surface-parity. -->

| Story slug | Intent | Use-case step | Migration | Status |
|---|---|---|---|---|
| `subagent-vocabulary-canonical-dir` | Adopt "subagent" term + `base/subagents/` canonical dir; ADR 0003 + CONTEXT.md glossary | 1 | none | todo |
| `subagent-claude-local` | Extend `AgentAdapter` with subagent fns; materialize Claude subagents verbatim into workspace `.claude/agents/` | 3 | none | todo |
| `subagent-codex-toml-global` | md→TOML transform + per-target effort/model validation; write Codex subagents to global `~/.codex/agents/` | 2 (V2) | none | todo |
| `subagent-gemini-strict-local` | md→reduced-md transform, strip to Gemini allowlist; write to workspace `.gemini/agents/` | 3 (V4) | none | todo |
| `guardrails-silent-defeat-warnings` | Warn on `AGENTS.override.md` shadow + Codex ≥90% of 32 KiB byte-budget | 5 | none | todo |
| `settings-gemini-global` | Deep-merge global `~/.gemini/settings.json`, retain unknown keys, 2-space | 2 | none | todo |
| `settings-codex-toml-global` | Zero-dep surgical patch-wins merge of global `~/.codex/config.toml` | 2 | none | todo |
| `local-delivery-model` | Probe Claude/Gemini workspace discovery; then rules ×3 carriers, subagents ×2, `--agent` selector + capability gate | 3,4 (V3) | none | todo |
| `disclaimer-output` | Per-agent unsupported/inert/reroute disclaimer, wired into normal + `--dry-run` | 5 | none | todo |
| `instruction-reference-switch` | Optional: Gemini/Claude instruction loading inline→reference | 2 | none | todo |
| `stale-knowledge-cleanup` | Retire drifted premises in repo comments + docs, each citing a live verdict | — (cross-cutting) | none | todo |

### Dependencies (build order)
- `subagent-vocabulary-canonical-dir` **blocks** all three `subagent-*` transform stories (it names the canonical dir).
- `subagent-claude-local` establishes the subagent adapter seam → **blocks** `subagent-codex-toml-global`, `subagent-gemini-strict-local`, `local-delivery-model`.
- `subagent-gemini-strict-local` **blocks** `local-delivery-model` (the local ×2 delivery needs the Gemini transform).
- `disclaimer-output` **related to** `local-delivery-model` + `guardrails-silent-defeat-warnings` (it aggregates their signals; the Codex reroute notice is first born inside `local-delivery-model`).
- `settings-*` are independent — parallelizable. `stale-knowledge-cleanup` runs last (verdicts already known; ordered last to avoid churn).

## Risks / Open questions
- **Local subagent discovery unverified for Claude/Gemini** (high impact): only the Codex *negative* is confirmed (X3, `.codex/agents/` inert). The `local-delivery-model` story opens with a headless discovery probe; if either tool doesn't load workspace agents, drop it from local delivery and disclaim like Codex. Blocked cheaply today by non-interactive auth walls (Claude keychain unreadable by subprocess; Gemini free-tier dead) — the same wall v0.4's sandbox track must crack.
- **Codex TOML editor is a hidden lift** — the D4 "flag cleared" verdict is about Codex *tolerating* merges, not editor feasibility. `settings-codex-toml-global` must not be under-scoped; round-trip test on a comment-laden fixture.
- **Codex subagent TOML field schema unverified** — `developer_instructions` + key names come from realign research, not live verification; `subagent-codex-toml-global` must confirm against the installed build before coding (wrong key ships silently-malformed).
- **Story #31** (`plans/archived/story-agup-agents-sync.md`, GH #31) is superseded by this index's `subagent-*` stories — its Gemini/Codex/global premises predate local-first. Close or re-point it rather than amend.
- Codex 32 KiB auto-split is warn-only in v0.3 (deferred). Instruction reference switch is optional — decide per-adapter.
