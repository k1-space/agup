---
slug: subagent-claude-local
parent: agup-v0-3-agent-surface-parity
use_case_ref: "step 3"
type: behavioral
status: ready
blocked_by: [subagent-vocabulary-canonical-dir]
blocks: [subagent-codex-toml-global, subagent-gemini-strict-local, local-delivery-model]
related: []
migration: none
tracker_ids: {github: 43}
---

# Materialize Claude subagents into the project workspace

## Goal
As the operator maintaining one canonical agent-config source for Claude, Codex, and Gemini, I want editing a canonical `base/subagents/*.md` file to materialize verbatim into the project workspace's Claude `.claude/agents/` directory via `agup sync --local`, so that a spawned Claude subagent in any project always runs the current canonical role definition with no hand-maintained per-tool copy left to drift out of sync.

## Context
`AgentAdapter` (`src/lib/adapter.ts`) has no subagent field today — `grep -rni subagent src/` returns 0 hits — and every project's `.claude/agents/` holds static hand-materialized copies with no regeneration path. This is the first of three per-tool subagent transforms; it establishes the adapter seam that the blocked Codex and Gemini stories extend.

## Acceptance Criteria
1. **Adoption, no `--force`:** Given a project workspace whose `.claude/agents/` already contains a stale hand-materialized file at a name matching a canonical `base/subagents/*.md` slug, plus one unrelated foreign file, When `agup sync --local` runs, Then the managed file is overwritten with the canonical markdown verbatim, the foreign file is left byte-identical, and only the managed file is recorded in `managed-files.json`.
2. **Propagation + idempotency:** Given a canonical `base/subagents/<slug>.md` file is edited, When `agup sync --local` runs twice in succession, Then the first run writes the edited content verbatim to the workspace `.claude/agents/<slug>.md`, and the second run reports `changed: 0` for that file.
3. **Dry-run visibility + seam scoping:** Given `agup sync --local --dry-run` is run against a canonical subagent that would adopt a stale file, When the command completes, Then it reports the intended write action for the Claude target without modifying the filesystem, and the Codex/Gemini subagent adapter fields remain null — their transforms are out of scope until their own stories land.

## Orientation
- `AgentAdapter` + registry live at `src/lib/adapter.ts:1-53`; no subagent-related fields exist yet — this story adds them, nullable per adapter (Codex/Gemini stay null until their own stories).
- The template to follow is the settings deep-merge block at `src/lib/sync.ts:122-138`: write-in-place via `writeFileIfChanged` (`src/lib/fs.ts:71-79`, byte-identical → no-op) and manifest-tracked via `addToManifest` (`src/lib/manifest.ts`, imported at `sync.ts:10`).
- Gotcha: `src/lib/sync-local.ts` (today's rule-copy path for `--local`) is the closer analog by scope but is **not** the template — it writes via raw `writeFileSync` gated on a sentinel comment and never calls the manifest, so it can't satisfy AC1/AC2's adoption + idempotent-no-op requirements. Route subagent materialization through the settings-block pattern instead.
- The foreign-symlink guard (`sync.ts:98-105`) only bails when an existing *symlink* target points elsewhere; it never fires on regular files — this is why adopting a stale hand-materialized subagent file needs no `--force`.
- Canonical subagent source dir is `base/subagents/*.md`, named by the blocking `subagent-vocabulary-canonical-dir` story — do not hardcode the dir before that story lands.

## Out of scope
- Codex and Gemini subagent transforms — `subagent-codex-toml-global`, `subagent-gemini-strict-local`.
- Per-target effort validation — the shared validator and the Claude/Codex accepted sets, including the universally-invalid error case (FR5/FR8, AC4b) — is introduced by `subagent-codex-toml-global`. This slice copies the Claude subagent verbatim; the effort gate that can reject an out-of-set value is added there.
- Rule delivery to Codex/Gemini workspace carriers, the `--agent` selector, and the capability gate — `local-delivery-model`.
- Disclaimer output — `disclaimer-output`.
