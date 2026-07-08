---
session: 4a8b17e8-02a9-4aed-9cb9-4a0a9caf1c79
skill: research
timestamp: 2026-07-07T06:53:18Z
---

# agup v0.3 — realign to 2026-07 agent surfaces

Source: research 2026-07-07 (Claude Code / Codex / Gemini docs + changelogs, last ~3mo). Verdict: shipped core valid; subagent plan + inline premise drifted.

## Still valid (no work)

- Global instruction targets: `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`, `~/.gemini/GEMINI.md`.
- Claude `@/abs/path` reference strategy; `permissions.allow` array + deep-merge into `settings.json`.
- Local rules → project `.claude/rules/`.
- Codex subagent plan (P4–P6): `.codex/agents/*.toml`, `name/description/developer_instructions`, `effort→model_reasoning_effort ∈ {minimal,low,medium,high,xhigh}`, `codex-model→model`. Exact match.

## Changes

### 1. Fix Gemini subagent plan (was P7/P8 — WRONG)

Reality: `~/.gemini/agents/*.md` + `.gemini/agents/*.md`, **markdown+YAML frontmatter**, body = system prompt. Fields: `name, description, kind, tools, mcpServers, model, temperature, max_turns, timeout_mins`.

- Drop "zod-strict → name+description only" premise.
- Reduce canonical subagent to Gemini's supported field subset; strip Claude/Codex-only keys (`effort`, `color`, `codex-model`, `permissionMode`, `hooks`, …) — validation rejects whole agent on invalid tool/model.

### 2. Codex 32 KiB guard (new risk)

`project_doc_max_bytes` default 32 KiB; Codex **silently truncates** AGENTS.md past budget (openai/codex #7138, #13386). Global `~/.codex/AGENTS.md` should stay small (~3 KB community guidance).

- Warn when composed Codex AGENTS.md nears budget.
- Consider: emit rules to nested/project scope instead of one fat global file.

### 3. Gemini reference strategy (inline premise stale)

Gemini CLI now supports `@file.md` imports (relative + absolute). G2 "inline only" is false.

- Option: switch Gemini adapter `inline`→`reference` like Claude. Removes duplication; needs approval-dialog check parity.

### 4. Claude subagent frontmatter widened (16 fields)

Plan P1 passes only `name/description/effort/codex-model`. Claude now: `tools, disallowedTools, model, permissionMode, maxTurns, skills, mcpServers, hooks, memory, background, isolation, color, initialPrompt`.

- Decide pass-through scope. Blocked on: unknown-key handling unverified (see Q).
- `/agents` wizard removed (v2.1.198) — docs/onboarding wording only.

### 5. Vocabulary / vault corrections (non-code)

- `bypassPermissions` still exists (+ `auto`, `dontAsk`, `manual` alias). Vault note `26-04-17` wrong.
- New `Tool(param:value)` permission syntax; `requiredMinimum/MaximumVersion` managed settings.
- Ecosystem converging on `AGENTS.md` (Gemini `context.fileName`, Codex `project_doc_fallback_filenames` both accept it).

## Out of scope (confirm)

Skills, hooks, commands, workflows, MCP, memory — now cross-agent, still deferred.

## Unresolved

- Does Claude ignore unknown subagent frontmatter keys? (undocumented, bug reports mixed #8501) — live test before pass-through.
- Does Gemini hard-reject extra unknown frontmatter keys, or ignore them?
- Is Claude user-level `~/.claude/rules/` path-scoping fixed (H2)? affects whether `sync --local` stays Claude-only.
- Adopt `AGENTS.md` as canonical base filename now that all three converge? (CONTEXT.md currently forbids the name at source.)
- Codex 32 KiB: warn-only vs auto-split — which?

## Sources

Claude: sub-agents, changelog, .claude-directory docs. Codex: subagents, agents-md, config-reference docs + openai/codex #7138 #13386; Simon Willison 2026-03-16. Gemini: subagents, gemini-md, settings docs + google-gemini/gemini-cli #14308.
