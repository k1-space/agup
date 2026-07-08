---
slug: subagent-codex-toml-global
parent: agup-v0-3-agent-surface-parity
use_case_ref: "step 2 (V2)"
type: technical
status: ready
blocked_by: [subagent-vocabulary-canonical-dir, subagent-claude-local]
blocks: []
related: []
migration: none
tracker_ids: {github: 44}
---

# Transform and deliver Codex subagents as global TOML

## Goal
As the operator maintaining one canonical agent-config source for Claude, Codex, and Gemini, I want `agup sync` to transform each canonical subagent into a Codex-native TOML file in the global `~/.codex/agents/` directory, so that editing one `base/subagents/*.md` file propagates to Codex without hand-authoring TOML or risking an agent that loads silently malformed.

## Context
Codex subagents load only from the global `~/.codex/agents/*.toml` — the project-scoped `.codex/agents/` is inert (`NO_SUCH_AGENT`, verified against codex 0.142.5, X3) — so this transform is the D9 exception to v0.3's local-first delivery model and runs on `agup sync` (global), not `agup sync --local`. `subagent-vocabulary-canonical-dir` settles the canonical `base/subagents/*.md` shape and `subagent-claude-local` establishes the `AgentAdapter` subagent seam this slice extends with the Codex-specific transform and per-target effort validation.

## Acceptance Criteria
- [ ] `agup sync` (global) writes each `base/subagents/*.md` to `~/.codex/agents/<slug>.toml` with fields `name`, `description`, `developer_instructions` (the markdown body), `model_reasoning_effort` (from `codex-effort` if present else `effort`), and `model` (from `codex-model` if present else `model`) — field key names confirmed against the installed `codex` build, not assumed from research. Local `.codex/agents/` receives no file.
- [ ] Effort is validated per target against shared named-constant sets (Codex `{none, minimal, low, medium, high, xhigh}`; Claude `{low, medium, high, xhigh, max}` or any integer). A value out-of-set for a target fails only that target — no file written for it, an error names the subagent, target, and value, the run exits non-zero — while other targets and other subagents still sync; a value invalid for **every** target (e.g. `extreme`) errors and writes nothing on all of them.
- [ ] An unchanged canonical source re-run reports `changed: 0` for the Codex TOML target, and `--dry-run` reports the write action without touching disk.

## Orientation
- `subagent-claude-local` adds the `AgentAdapter` subagent path + transform seam in `src/lib/adapter.ts`; this slice's Codex target is global (`~/.codex/agents/`), unlike Claude's workspace-local target.
- TOML field names are sourced from `plans/v0.3/4a0a9caf1c79-research-agup-v0-3-realign.md` (Codex subagents docs) — marked "still valid, no work" but never live-verified; verification tested Codex discovery/settings (X3/X5), not the subagent TOML schema. Confirm `developer_instructions` and the other keys against the installed `codex` build before writing the transform — a wrong key ships a silently-malformed agent that no diff-against-self test would catch.
- Precedent for global, non-symlinked per-tool materialization: Claude settings deep-merge in `src/lib/sync.ts` (write-in-place, manifest-tracked, `writeFileIfChanged`).
- Codex's `model_reasoning_effort` is not locally validated by Codex itself — a bad value ships to the API and fails at call time, so agup must validate before writing.

## Out of scope
- Local `.codex/agents/` delivery — tool-inert (X3); reporting the reroute-to-global in disclaimer output is `local-delivery-model` / `disclaimer-output`.
- Claude and Gemini subagent transforms — `subagent-claude-local`, `subagent-gemini-strict-local`.
- Codex `config.toml` settings merge — separate surface, `settings-codex-toml-global`.
- Codex 32 KiB truncation warning — `guardrails-silent-defeat-warnings`.
