---
date: 2026-07-07
status: settled — local-first delivery, all supported agents; parity mechanics unchanged
relates: 8de8376b94da-prd-v0-3-agent-surface-parity.md, 1836e78bf8a3-research-subagent-read-scope.md
---

# v0.3 — agent-surface parity + local-first delivery (all supported agents)

## Scope

Every agent agup already supports: **Claude, Codex, Gemini**. One track — the delivery model is inherently cross-agent, so no per-agent split. Docker sandbox is the only carve-out → `../v0.4/` (Claude-only).

## Delivery model — local-first (settled)

Two layers, by what reads them:

| layer | contents | where | who reads it |
|---|---|---|---|
| **global** | main structure file + settings (per-agent tuned) | `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`, `~/.gemini/GEMINI.md` + settings files | **main** agent, auto-injected |
| **local** | rules + subagents | project workspace (`.claude/rules/`, `.gemini/agents/`, …) | **subagents** (read by reference) + main agent (auto-load) |

- **Rules + subagents go local for ALL agents** — not a Gemini-only fallback. Local is the single carrier every subagent can read (Gemini's `read_file` workspace-lock is satisfied inside the workspace; Claude + Codex read it too). Choosing it *uniformly*, even where global-read works, is what **dissolves the sandbox read-scope problem** and makes v0.3-local ≡ v0.4-sandbox (sandbox = project = workspace).
- **Settings stay global** (per-agent tuned). Not delivered local — removes any need to verify project-level settings support (esp. Codex `config.toml`).
- **Global = the auto-injected entry only.** The main structure file carries general guidance + the one line: *"When you delegate, point the subagent at the relevant local rule file path and act against it."* No baking / injecting rules into subagent defs.
- **Exception — Codex project subagents are inert** (X3, `NO_SUCH_AGENT`). The one thing that can't go local; Codex subagents stay global (`~/.codex/agents/`) with a reported disclaimer.
- **Disclaimer output** after sync — per-agent, list what's unsupported/inert; never silent.
- **Selector** — extend the existing `--agent` flag to `--local` (choose which agents to scaffold here); capability gate auto-skips + reports the rest.

**Trade-off (small):** a universal rule is now delivered per-project instead of living in one global file, so propagating a change = re-run `agup sync --local` per project. Cheap because the canonical source stays single (`$AGENTS_HOME`) and agup automates the copy — and it buys subagents actually reading rules on all three agents.

## Evidence — who can read a global rule by reference

Why local is the universal choice (research + live test):

| agent | reads global by ref? | basis |
|---|---|---|
| Claude | ✓ local / ✗ sandbox | live-tested subagent Read of `~/.config/agents/…` + `~/.claude/CLAUDE.md` (local); sandbox → EPERM (#29013/#56686) |
| Codex | ✓ always | seatbelt restricts writes not reads |
| Gemini | ✗ always | `read_file` workspace-lock (#13669) |

Local is the only carrier readable by every subagent → deliver there uniformly.

## Layering maps to agup source

- `base/instructions.md` → global main structure (general).
- `<agent>/instructions.md`, `<agent>/settings.*` → per-agent global tuning.
- `base/rules/`, `base/subagents/` → **local** (workspace).

## Parity work (from the PRD, mechanics unchanged)

`8de8376b94da-prd-v0-3-agent-surface-parity.md` — subagent sync (Claude md / Codex TOML / Gemini strict reduced schema), settings parity (**now global-only** per above), guardrails (override-shadow, 32 KiB budget), vocabulary (ADR 0003 "subagent"). **To reconcile into the PRD:** replace D6/FR14-15/O5 with this local-first model — drop all "path-scoping" language, state settings-global, add the disclaimer output + Codex-subagent exception.

## Open

- Gemini local delivery: build now (its only path) vs disclaim "not ready" for now.
- Selector shape: `--agent` flag vs interactive checkpoint.
- Whether the global main structure file should also be deliverable local (for the sandbox, it may be simpler to inject as a project file) — decide in v0.4.
