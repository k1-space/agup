---
date: 2026-07-07
status: unified track — all supported agents, rule-reference + parity
relates: 8de8376b94da-prd-v0-3-agent-surface-parity.md, 1836e78bf8a3-research-subagent-read-scope.md
---

# v0.3 — agent-surface parity + local/global rule-reference (all supported agents)

## Scope

Every agent agup already supports: **Claude, Codex, Gemini**. One track, no per-agent split — the rule-reference capability is inherently cross-agent (Gemini behaves differently from Claude/Codex), so splitting agents fragments one feature and churns. Docker sandbox is the only thing carved out → `../v0.4/` (Claude-only).

Two bodies of work here:
1. **Local/global rule-reference** — capability-gated per agent + a disclaimer output.
2. **Agent-surface parity** — the existing PRD (`8de8376b94da-…`): subagent sync, settings parity, guardrails, vocabulary.

## Rule-reference — who reads global, who needs local

Can a spawned subagent read a **global** rule file **by reference** (coordinator hands it the path)?

| agent | reads global by ref? | basis |
|---|---|---|
| Claude | **✓** (local/non-sandbox) | live-tested this session — subagent Read `~/.config/agents/…` + `~/.claude/CLAUDE.md` both succeeded |
| Codex | **✓** | seatbelt restricts writes not reads — reads anywhere (`ReadOnlyAccess` off by default) |
| Gemini | **✗** | `read_file` → `WorkspaceContext.isPathReadable()` hard workspace-lock, always (not just sandbox); `--include-directories` broken for reads (#13669) |

→ **Only Gemini needs `--local`.** Claude + Codex reach global rules directly. For Gemini the rule must sit inside the workspace for `read_file` to accept it — local delivery is its *only* working path, not a nice-to-have.

Local-delivery surfaces, if used:

| local surface | Claude | Codex | Gemini |
|---|---|---|---|
| rules | ✓ | ✓ | ✓ |
| subagents | ✓ | ✗ **inert** (X3) | ✓ |

Only genuinely dead surface: **Codex project subagents**.

## Design

- **Default = read global by reference.** Global instructions carry one line: *"When you delegate, point the subagent at the relevant rule file path and act against it."* Free for Claude + Codex. No baking / injecting / composing.
- **Gemini fallback = local delivery.** `agup sync --local` copies rules into the project so `read_file` accepts them.
- **Disclaimer output after sync** — per-agent, list what's unsupported/inert; never silent. E.g. `Codex: project subagents inert — skipped`, `Gemini: global read-by-reference unsupported — delivered locally`.
- **Selector** — extend the existing `--agent` flag to `--local` (choose which agents to scaffold here); the capability gate auto-skips + reports the rest.

## Parity work (from the PRD, unchanged mechanics)

`8de8376b94da-prd-v0-3-agent-surface-parity.md` — subagent sync (Claude md / Codex TOML / Gemini strict reduced schema), settings parity (Gemini `settings.json`, Codex `config.toml`), guardrails (override-shadow, 32 KiB budget), vocabulary (ADR 0003 "subagent"). **To fold in:** the rule-reference finding above replaces D6/FR14-15/O5 — drop all "path-scoping" language; add the who-reads-global table + disclaimer output.

## Open

- Claude global-read confirmed only local/non-sandbox, one machine — sandbox case is `../v0.4/`.
- Gemini local delivery: build now (its only path) vs disclaim "not ready" for now? (give a chance, else disclaim.)
- Selector shape: `--agent` flag vs interactive checkpoint.
- PRD still frames scope as "parity across 3" — reconcile it to this unified track + the rule-reference correction before writing the epic.
