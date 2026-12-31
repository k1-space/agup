---
session: 9be35545-cdb3-449b-80d7-7ef660000717
skill: none (transcript mining of session 4a8b17e8)
timestamp: 2026-07-07
supplements: 4a0a9caf1c79-research-agup-v0-3-realign.md
---

# Restored context — dropped from research artifact

Source: full-transcript mining of research session 4a8b17e8. Artifact faithful in direction, lossy in substance: confidence ratings stripped, two hedged claims hardened, shipped-code risks omitted.

## Shipped-code risks (not in artifact)

1. **Codex `~/.codex/AGENTS.override.md` beats `~/.codex/AGENTS.md`** — first non-empty file wins at home level. agup's live symlink target (X4) silently loses if an override file exists. Also `CODEX_HOME` env relocates the dir.
2. **"Only Claude has JSON settings" (C11/X5/G5) now incomplete** — Gemini has `settings.json` (context/tools + `context.fileName`); Codex has `~/.codex/config.toml` (`project_doc_max_bytes`, `project_doc_fallback_filenames`, `model_instructions_file`, `agents.<name>.*`). Candidate new managed surfaces.

## Hardened claims → actual confidence

- **Gemini strictness**: docs silent on unknown-key handling. "Rejects whole agent" comes from issues #14308 + third-party #473 (invalid tool/model), not official docs. Confidence: medium.
- **Codex "Exact match"**: schema validated, but #18823 (requests misrouted to skills) and #15250 (subagents inaccessible from tool-backed sessions) undercut reliability. GA only after preview flag.
- **Claude `effort`**: default likely `inherit`; `xhigh` validity + per-subagent effort unconfirmed (open FR #31536). Artifact presents enum as settled.
- **Codex 32 KiB**: reference says per-file ("bytes read from AGENTS.md"), guide says combined budget. Unresolved which.
- **H2 (`~/.claude/rules/` path-scoping)**: confidence low, "possibly fixed — needs live check."

## Field-level detail (needed to build transforms)

- **Gemini agent frontmatter**: `kind` local(default)|remote; `model` default inherit; `temperature` default 1 (0.0–2.0); `max_turns` 30; `timeout_mins` 10; `name` lowercase slug only; `tools` wildcards `*`,`mcp_*`,`mcp_server_*`, inherits all if omitted; `mcpServers` inline. Body MUST follow triple-dash frontmatter = system prompt.
- **Codex agent TOML extras**: `sandbox_mode`, `mcp_servers`, `skills.config`, `nickname_candidates` (ASCII slug rules). Alt definition path: `agents.<name>.config_file` in config.toml.
- **Claude agent frontmatter**: `model` enum sonnet|opus|haiku|fable|full-id|inherit(default); possible 17th field `prompt` beside `initialPrompt`; `memory` scope user|project|local backed by `~/.claude/agent-memory/<name>/`. `Task`→`Agent` tool rename v2.1.63 (perm syntax `Agent(model:opus)`).
- **Claude relevant bugs**: #13627 (agent body not injected via Task), #30703 (`.claude/agents/` fields silently ignored for team agents), #18784 (frontmatter constraints ignored at selection), #11205, #18200, #37516.

## AGENTS.md support matrix (session evidence)

| Tool | Reads AGENTS.md? | Mechanism |
|---|---|---|
| Claude Code | No evidence in session | stays CLAUDE.md + @imports |
| Gemini | Yes, opt-in | `settings.json` `context.fileName: ["AGENTS.md",...]` (default GEMINI.md) |
| Codex | Yes, native default | `AGENTS.override.md` → `AGENTS.md` → `project_doc_fallback_filenames`; one file per dir, root-down concat, closest truncated first at 32 KiB |

## Misc restored

- Gemini 3-tier load: global `~/.gemini/GEMINI.md` → workspace/parents → JIT ancestor scan. `/agents refresh` command exists.
- Claude changelog: subagents background-by-default; `agent_needs_input`/`agent_completed` hooks; partial-work on rate-limit; permission path grammar (`//`=abs, `~/`, `/`=project-rel).
- Vault heavily Claude-weighted; near-empty Codex/Gemini spec → little to go stale there.
- ~3 KB global AGENTS.md guidance provenance: danielvaughan.com Codex KB posts (2026-03/04) + #7138 #13386.
- Wrong vault note: `26-04-17-claude-code-loop-orchestration-2026.md` (bypassPermissions claim).
