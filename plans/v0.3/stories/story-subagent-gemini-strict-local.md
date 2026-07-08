---
slug: subagent-gemini-strict-local
parent: agup-v0-3-agent-surface-parity
use_case_ref: "step 3 (V4)"
type: technical
status: ready
blocked_by: [subagent-vocabulary-canonical-dir, subagent-claude-local]
blocks: [local-delivery-model]
related: []
migration: none
tracker_ids: {github: 45}
---

# Transform Gemini subagents to the strict reduced schema locally

## Goal
As the operator maintaining one canonical agent-config source, I want each canonical subagent transformed into Gemini's strict reduced frontmatter schema and materialized into the project workspace `.gemini/agents/`, so that Gemini loads the subagent instead of rejecting it whole over one unrecognized key.

## Context
Gemini validates subagent frontmatter with a strict Zod schema that rejects an entire agent file on any unrecognized key, wrong type, or missing `description` — a stricter contract than the "name and description only" premise a prior story shipped with. `base/subagents/*.md` is Claude-shaped canonical markdown (full frontmatter + body as the system prompt); per the local-first delivery model, the Gemini-transformed output targets the project workspace `.gemini/agents/`, not a global dir.

## Acceptance Criteria
- [ ] For a canonical subagent whose frontmatter includes keys outside Gemini's recognized allowlist (`name`, `description`, `kind`, `tools`, `model`, `temperature`, `max_turns`, `timeout_mins`, `display_name`, `mcp_servers`), the generated Gemini file's frontmatter contains only the allowlisted keys that are present-and-valid in the source — every other key is stripped, never passed through.
- [ ] The transform writes one Gemini-shaped markdown file (reduced frontmatter + body as system prompt) per canonical subagent into the project workspace `.gemini/agents/` dir, following the existing managed-target ownership contract (create/overwrite idempotently, foreign files untouched, write recorded in `managed-files.json`).
- [ ] `bun run check` passes.

## Orientation
- The Gemini allowlist is schema-exact and larger than "name + description only" — the stale premise from the earlier subagent-sync story. Verified allowlist: `name` (slug `^[a-z0-9-_]+$`), `description` (required, non-empty), plus any present-and-valid `kind`, `tools[]`, `model`, `temperature`, `max_turns`, `timeout_mins`, `display_name`, `mcp_servers`.
- Gemini rejects the whole agent file on any unrecognized frontmatter key, missing `description`, or wrong type — so the key-stripping must be exhaustive against the allowlist, not best-effort.
- The exact per-turn-budget field name is `timeout_mins` — a common typo target (not `timeout` or `max_time`).
- Target is the project workspace `.gemini/agents/`, never a global `~/.gemini/agents/` dir — Gemini subagents are local-only under the local-first delivery model.
- `subagent-claude-local` establishes the `AgentAdapter` subagent-fn seam and the canonical input shape this transform consumes — re-verify that seam's current shape before wiring in the Gemini transform.
- Materialization follows the existing "materialize, not symlink" precedent (already used for Claude settings deep-merge) — write-in-place, manifest-tracked, idempotent — not the compose→cache→symlink pipeline used for the global structure file.

## Out of scope
- Codex subagent transform (TOML, global target) — separate story.
- Per-target effort/model enum validation — a cross-cutting validator shared across adapters, not specific to Gemini's key-stripping.
- Local delivery model orchestration (rules delivered to all three carriers, the `--agent` selector, the capability gate) — separate story.
- The Gemini workspace-agent discovery probe (confirming Gemini actually loads `.gemini/agents/*.md` from a project) — an open risk folded into the local-delivery-model story's first task, not this transform.
