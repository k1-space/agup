---
slug: agup-v0-3-agent-surface-parity
status: ready
blocked_by: []
blocks: []
related: []
migration: none
tracker_ids: {github: 41}
---

# agup v0.3 — Agent-Surface Parity (Global Delivery)

> **SCOPE CORRECTION 2026-07-08 — local-first DROPPED; v0.3 is global-only.**
> The prior local-first model rested on decision D6, itself resting on two now-refuted claims from probe session `1836e78bf8a3`: (a) "Codex `.codex/agents/` inert (X3, `NO_SUCH_AGENT`)" and (b) "subagent file-reads are workspace-scoped, so rules must be delivered local." Vendor docs + K1's live test refute both. Ground truth ([[project-agent-loading-ground-truth]], `reference_agent_cli_docs`): **all three CLIs load subagents from a global user dir** — Claude `~/.claude/agents/*.md`, Codex `~/.codex/agents/*.toml`, Gemini `~/.gemini/agents/*.md`. Rules already reach every session (main + subagent) via the auto-injected global instruction file agup composes. The read-by-reference-under-sandbox concern is a **v0.4** (Docker-sandbox) matter — deferred, re-verify vs docs then. v0.3 delivers every surface **globally**; there is no `agup sync --local`.

## Problem
`agup` syncs one canonical source into Claude, Codex, and Gemini — but subagents
are unmanaged: each tool's agent dir holds static hand-materialized copies with no
regeneration path (`grep -rni subagent src/` → 0 hits at v0.2), so changing one
subagent means hand-editing every tool's dir in every tool's format. Meanwhile
several v0.2 adapter premises drifted against 2026-07 reality (Gemini's strict Zod
schema, Codex's silent 32 KiB truncation, both tools' settings files), and sync can
still silently lose content (Codex override-shadow, byte-budget truncation). A
successful-looking sync can leave an agent misconfigured with zero operator signal.

## Outcome / Definition of Done
- **Zero hand-maintained tool-config files** across covered surfaces (instructions,
  rules, settings, subagents) × 3 agents: after the first v0.3 sync adopts them,
  every covered file in a target dir is agup-managed or explicitly foreign-and-untouched.
- **One canonical edit → one command propagates everywhere:** editing one
  `base/subagents/*.md` and running `agup sync` reflects the change in every
  deliverable tool's **global** agent file in native format — Claude `~/.claude/agents/*.md`
  (verbatim), Codex `~/.codex/agents/*.toml` (transform + effort-validate), Gemini
  `~/.gemini/agents/*.md` (strict-allowlist transform).
- **Rules reach every session globally:** rules compose into each tool's auto-injected
  global instruction file (`~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`, `~/.gemini/GEMINI.md`);
  main agent and spawned subagents receive them as base context. No project-local rule copy.
- **Idempotent:** an unchanged source re-run reports `changed: 0` on every surface
  (excludes Gemini's own deprecated-key self-migration).
- **No silent loss:** every known silent-defeat condition warns (Codex override-shadow,
  byte-budget), and a canonical subagent that would produce a tool-invalid file surfaces
  a warning rather than shipping silently.
- `bun run check` green (format, lint incl. no-`as`, typecheck, tests).

## Use-Case Narrative
- **Actor:** K1, the operator maintaining one canonical agent-config source for Claude, Codex, Gemini.
- **Goal:** edit one canonical artifact and have every covered config surface of all three CLIs — including subagents — regenerate globally in native format, with no hand-maintained per-tool file left behind and a clear signal wherever a surface can't be delivered.
- **Preconditions:** canonical source at `$AGENTS_HOME` (`base/{instructions,rules,subagents}`, per-agent instructions/settings); `agup` installed; the three CLIs installed.
- **Main scenario:**
  1. Operator edits a canonical artifact — a subagent, a rule, or a setting — in `$AGENTS_HOME`.
  2. Runs `agup sync`: **all** global surfaces regenerate — main instruction file + composed rules (all three), settings (all three), and subagents into every tool's global agent dir (`~/.claude/agents/`, `~/.codex/agents/`, `~/.gemini/agents/`).
  3. A subagent spawned in any of the three tools, in any project, loads the regenerated definition from its global agent dir and reads current rules via the auto-injected global instruction file.
  4. The run warns on any silent-defeat condition and on any canonical subagent that would produce a tool-invalid file.
- **Variations / extensions:**
  - **Adoption (V1):** a stale hand-materialized file at a managed name is overwritten to generated content; foreign files (no canonical counterpart) are untouched — no `--force` needed for regular files.
  - **Divergent effort (V2):** a value valid for one target but out-of-set for another fails only that target with a clear message and non-zero exit, while other targets still sync.
  - **Selector (V3):** `--agent` narrows the set of tools synced.
  - **Gemini strictness (V4):** canonical keys outside Gemini's allowlist are stripped so the agent still loads instead of being whole-rejected.

## Story Index

| Story slug | Intent | UC step | Status |
|---|---|---|---|
| `subagent-vocabulary-canonical-dir` | Adopt "subagent" term + `base/subagents/` canonical dir; ADR + glossary | 1 | ✅ #42 |
| `subagent-codex-toml-global` | md→TOML transform + per-target effort/model validation; global `~/.codex/agents/` | 2 (V2) | ✅ #44 |
| `guardrails-silent-defeat-warnings` | Warn on `AGENTS.override.md` shadow + Codex byte-budget | 4 | ✅ #46 |
| `settings-gemini-global` | Deep-merge global `~/.gemini/settings.json`, retain unknown keys | 2 | ✅ #47 |
| `settings-codex-toml-global` | Zero-dep surgical patch-wins merge of global `~/.codex/config.toml` | 2 | ✅ #48 |
| `subagent-claude-global` | Materialize Claude subagents verbatim into **global** `~/.claude/agents/` (rework of #43, was local) | 2 | 🔧 rework |
| `subagent-gemini-strict-global` | md→reduced-md allowlist transform into **global** `~/.gemini/agents/` (rework of #45, was local) | 2 (V4) | 🔧 rework |
| `remove-local-delivery` | Delete `sync --local`, `syncLocal`, local manifest, git-exclude, local rules/subagent materialization | — | 🆕 replaces #49 |
| `subagent-validity-warning` | Warn when a canonical subagent would produce a tool-invalid file (e.g. description-less → Gemini-rejected) | 4 | 🆕 (was #50) |
| `instruction-reference-switch` | Optional: Gemini/Claude instruction loading inline→reference | 2 | ○ optional #51 |
| `stale-knowledge-cleanup` | Retire drifted premises — local-first, X3 "inert", per-file-budget wording — each citing a live/doc verdict | — | last #52 |

### Dependencies (build order)
- `subagent-claude-global` + `subagent-gemini-strict-global` first (restore global subagent delivery), then `remove-local-delivery` (peel the local path once nothing depends on it).
- `subagent-validity-warning` after both transforms are global (it inspects transform output).
- `settings-*` and the four ✅ subagent/guardrail stories are independent/done.
- `stale-knowledge-cleanup` runs last.

## Risks / Open questions
- **v0.4 sandbox read-scope (deferred).** Under a future Docker sandbox, a subagent's runtime file-reads may be workspace-scoped (Gemini `validatePathAccess`; Claude subagent-read bugs #29013/#56686 — from the tainted probe batch, re-verify vs docs in v0.4). Does **not** affect v0.3 global delivery: subagent *definitions* load from the global dir (the tool loads them; not a sandboxed read), and rules arrive via the auto-injected global instruction file. Revisit only if v0.4 introduces sandboxed subagent rule-reads.
- **Codex byte-budget is combined-chain, not per-file** (docs `guides/agents-md`): `#46` warns on agup's single global `AGENTS.md` at 90% — a lower-bound proxy; it won't catch truncation from combined global+nested size. Fold the wording fix into `stale-knowledge-cleanup`.
- **Reworking merged #43/#45:** transforms are behavior-preserving and reused; only the delivery target moves local→global and the local wiring is deleted. Watch for orphaned manifest/git-exclude code.
- **Story #31** (`plans/archived/story-agup-agents-sync.md`, GH #31) superseded — close or re-point.
