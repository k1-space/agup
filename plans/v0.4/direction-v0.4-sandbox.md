---
date: 2026-07-07
status: new track — Docker-sandbox bootstrapper, Claude-only
relates: 1836e78bf8a3-direction-reframe-sandbox-bootstrap.md, ../v0.3/1836e78bf8a3-research-subagent-read-scope.md
---

# v0.4 — agup as Docker-sandbox bootstrapper

## Scope

agup makes a client work **out of the box** in a Docker-style disposable sandbox. **Claude Code ONLY for now** (Codex/Gemini sandbox → later). "Sandbox" = Docker disposable env, client-agnostic — NOT any client's built-in sandbox mode.

## Goal

Minimal image + Claude CLI + agup + `$AGENTS_HOME` + **injected `ANTHROPIC_API_KEY`** → `agup sync` → spawn agent → confirm it loads instructions/rules/subagents and reads in-project rules.

## Read-scope — dissolved by v0.3's local-first model

The sandbox's one new hazard was **Claude losing global-read** (sandbox-strict → EPERM outside project, #29013/#56686; Gemini/Codex are mode-independent). But v0.3 already delivers rules + subagents **local (in the workspace) for all agents** — so nothing is read from outside the workspace, and the hazard never fires. **Sandbox = project = workspace; the v0.3 local model runs unchanged inside the box.** Evidence: `../v0.3/1836e78bf8a3-research-subagent-read-scope.md`.

So v0.4 is not a read-scope battle — it's: **run the v0.3 local model in a Docker box + inject auth + place the global structure file.** The real crux is **auth**.

## Auth — the gating decision

API-key injection IS acceptable as "out of the box." Sandbox image injects `ANTHROPIC_API_KEY`. (Claude OAuth keychain + Gemini free-tier can't auth non-interactively anyway — see headless-auth memory.) A client that can't auth non-interactively can't work out-of-the-box.

## Next

1. Research + verify Claude's non-interactive auth contract for a sandbox.
2. Docker smoke test (the goal above).
3. Write the v0.4 PRD.

## Open

- Minimal base image choice; how `$AGENTS_HOME` + keys get injected.
- Whether `--local` (in-project rule delivery) is the sandbox read-scope mechanism, or a new sandbox-specific path.
- Codex/Gemini sandbox parity — deferred; auth differs per client.
