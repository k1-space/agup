---
date: 2026-07-07
status: scope re-cut — Claude-only local rule-reference
supersedes: the multi-client scope of 8de8376b94da-prd-v0-3-agent-surface-parity.md (now ../v0.3.5/)
---

# v0.3 — Claude Code, local rule-reference

## Scope

Claude Code ONLY. Roadmap re-cut this session:
- Gemini + Codex agent-surface parity → `../v0.3.5/`.
- Docker-sandbox bootstrap → `../v0.4/`.
- v0.3 keeps just the **local rule-reference clarification** for Claude.

## Goal

Main Claude agent picks up global instructions (`~/.claude/CLAUDE.md`) on startup — already works. When it delegates, its instructions tell it to **point each subagent at the relevant rule file path** and act against it. Subagent reads that path **by reference**.

## Read-scope — live-verified, local

Spawned a real Claude subagent (2.1.202) this session; it **Read** two out-of-project global paths successfully:
- `/Users/k1/.config/agents/base/rules/git.rules.md`
- `/Users/k1/.claude/CLAUDE.md`

→ In local (non-sandbox) mode the subagent-read "bug" that founded `--local` (bugs #56686/#29013) **does not bite**. Read-by-reference to a **global** path works. `--local` in-project copying is **not required** for v0.3.

The sandbox read-scope constraint (Gemini workspace-lock, Claude sandbox-strict EPERM) is real but belongs to `../v0.4/` — it only bites under Docker sandboxing.

## Deliverable

- One line in global instructions: *"When you delegate, point the subagent at the relevant rule file path and tell it to act against it."*
- Rules stay plain files at the canonical global location (`$AGENTS_HOME`). No baking / injecting / composing into subagent defs.

## Local-sync — per-agent capability

Local surface support is not uniform (`../v0.3.5/1836e78bf8a3-research-agent-loading-scopes.md` §3, X3):

| local surface | Claude | Gemini | Codex |
|---|---|---|---|
| rules | ✓ | ✓ | ✓ |
| subagents | ✓ | ✓ | ✗ inert (`NO_SUCH_AGENT`) |

Only **Codex project subagents** are inert. Gemini local works (its limit is sandbox read-scope → v0.4). So `agup sync --local` needs to know *which agent*:
- **Capability gate** (automatic): skip the unsupported surface (Codex subagents), report the omission — never silent. Already parity-PRD FR15.
- **Operator selector**: `--agent <claude|codex|gemini>` chooses which agent(s) to scaffold in this project. `--agent` flag already exists; extend to `--local`.

v0.3 is Claude-only so the selector is trivial here (only `claude`); the gate's value lands when Codex/Gemini enter (v0.3.5). Shape (flag vs interactive checkpoint) + placement is an open question below.

## Open

- Test scope: one machine, permissive local settings, `~/.config` + `~/.claude` specifically. Confirm across other global paths / other settings before calling it universal.
- Does Claude **global subagent sync** (`base/subagents/*` → `~/.claude/agents/`) belong in v0.3 or v0.3.5? It's Claude but global, not local.
- If v0.3 drops `--local`, does `--local` stay in the codebase for the sandbox track (v0.4) or get removed then re-added?
- Local-sync agent selector: `--agent` flag vs interactive checkpoint prompt? Land the mechanism in v0.3 (Claude-only, trivial) or defer to v0.3.5 (where per-agent gating earns its keep)?
