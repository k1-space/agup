---
slug: agup-agents-sync
parent: none
use_case_ref: none
type: technical
status: ready
blocked_by: []
blocks: []
related: []
migration: none
tracker_ids: {github: 31}
---

# agup sync materializes canonical agent definitions per tool

## Goal
As an engineer running Claude Code, Codex, and Gemini side by side, I want `agup sync` to materialize one canonical set of subagent definitions into each tool's native agent format so that editing a single file updates every tool with no extra manual step.

## Context
Canonical subagent definitions live in `base/agents/*.md` (markdown with Claude-shaped frontmatter: `name`, `description`, optional `effort`, optional `codex-model`). Tool loaders differ: Claude Code reads markdown and ignores unknown frontmatter keys; Codex reads TOML only; Gemini CLI validates frontmatter against a strict schema that rejects agents carrying unknown keys. Tool agent directories currently hold static hand-materialized copies with no regeneration path; agup sync handles instructions, rules, and settings but not agents.

## Acceptance Criteria
- [ ] `agup sync` materializes every `base/agents/*.md` into each supported tool's agent directory in its native format — Claude: the markdown verbatim; Codex: TOML with `name`, `description`, `developer_instructions` (the markdown body), `effort` mapped to `model_reasoning_effort`, `codex-model` mapped to `model`; Gemini: markdown with frontmatter reduced to `name` and `description`.
- [ ] Agent materialization follows the existing sync contract: manifest-tracked, idempotent (unchanged source writes nothing), visible in `--dry-run`, and files agup did not create in target directories are left untouched.

## Orientation
- `AgentAdapter` in `src/lib/adapter.ts` is the per-tool seam (path functions + loading strategy); `runSync` in `src/lib/sync.ts` iterates `ADAPTERS` and writes through `writeFileIfChanged` plus the `managed-files.json` manifest. Settings sync in the same file is the existing example of a non-symlink, per-tool materialization.
- Gemini CLI's subagent frontmatter schema is zod `.strict()` — one unknown key rejects the whole agent. Gemini output must be reduced, not copied.
- Codex reads only `*.toml` in its agents directory; `model_reasoning_effort` accepts `minimal|low|medium|high|xhigh`, with `xhigh` valid only on models that support it.
- Rejected: skillshare `sync agents` — it symlinks markdown verbatim and has no per-tool agent transform (its md→TOML transforms exist only for "extras"), which is what forced hand-materialization.

## Out of scope
- Cursor and opencode adapters — agup ships claude/codex/gemini adapters today; new adapters are a follow-up story.
- Project-level agent sync via `agup sync --local` — follow-up.
- Agent content changes — the four role agents' bodies are inputs to this story, not part of it.
