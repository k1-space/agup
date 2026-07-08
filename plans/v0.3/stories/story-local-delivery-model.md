---
slug: local-delivery-model
parent: agup-v0-3-agent-surface-parity
use_case_ref: "steps 3,4 (V3)"
type: behavioral
status: ready
blocked_by: [subagent-claude-local, subagent-gemini-strict-local]
blocks: []
related: [disclaimer-output]
migration: none
tracker_ids: {github: 49}
---

# Deliver rules and subagents to the project workspace, selectably

## Goal
As the operator maintaining one canonical agent-config source for Claude, Codex, and Gemini, I want `agup sync --local` to deliver rules into every tool's workspace carrier and subagents into every tool workspace confirmed to load them — narrowed by `--agent` and never silently dropping an unsupported surface — so that a subagent spawned in any project, in any of the three tools, can read the current rules and role definitions instead of falling back to stale hand-copied files or missing them without warning.

## Context
`agup sync --local` today materializes rules into Claude's `.claude/rules/` only, with no `--agent` filter and no subagent delivery of any kind. Codex's project-scoped `.codex/agents/` is confirmed inert (`NO_SUCH_AGENT`); whether Claude `.claude/agents/` and Gemini `.gemini/agents/` actually load workspace-scoped agents has not yet been confirmed live.

## Acceptance Criteria
- **Given** a project workspace with an `$AGENTS_HOME` rule set and no prior local sync, **When** `agup sync --local` runs, **Then** rules are materialized into all three workspace carriers — Claude `.claude/rules/`, Codex `AGENTS.md`, Gemini `GEMINI.md` — each sentinel-gated, git-excluded via `agup-*`, and idempotent (an immediate second run reports `changed: 0` on every carrier).
- **Given** a headless discovery probe confirms a tool loads project-scoped agents, **When** `agup sync --local` runs, **Then** `base/subagents/*.md` files are materialized into that tool's workspace agent dir (Claude `.claude/agents/`, Gemini `.gemini/agents/`); **given** a tool's local subagent discovery is not confirmed — Codex, known inert, or either of Claude/Gemini if the probe finds it doesn't load workspace-scope agents — **then** the run writes no local subagent file for that tool and reports it as delivered by the global `agup sync` run instead, never a silent skip.
- **Given** `--agent codex` is passed to `agup sync --local`, **When** the run executes, **Then** the capability gate auto-skips Codex's unsupported local-subagent surface, writes no file for it, and reports the skip; **given** no `--agent` flag is passed, **then** every local surface supported by every discovery-confirmed agent is scaffolded by default.

## Orientation
- Codex's project-scoped `.codex/agents/` inertness is a confirmed live verdict (`NO_SUCH_AGENT`); Claude `.claude/agents/` and Gemini `.gemini/agents/` workspace-agent discovery is not — this story's probe is what confirms or refutes it, and the fallback (drop + disclaim like Codex) applies uniformly to whichever tool fails, not just Codex.
- The two blocking stories land the per-tool subagent materialize functions (Claude verbatim copy, Gemini key-stripped transform); this story wires local delivery, probe-gating, and the `--agent` selector around them — it does not itself define a transform.
- The Codex-reroute (and any probe-driven) skip notice this story reports is the first signal `disclaimer-output` later aggregates into the full per-agent disclaimer — this story only needs to surface the fact of the skip, not render the final disclaimer format.

## Out of scope
- Disclaimer output formatting/aggregation across surfaces — owned by `disclaimer-output`.
- Per-tool subagent content transforms themselves — established by `subagent-claude-local` / `subagent-gemini-strict-local`, consumed here.
- Codex subagent delivery to `~/.codex/agents/*.toml` — that is the global `agup sync` path (`subagent-codex-toml-global`), not `--local`.
