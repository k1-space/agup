---
date: 2026-07-07
status: new track — Docker-sandbox bootstrapper, Claude-only
relates: 1836e78bf8a3-direction-reframe-sandbox-bootstrap.md, 1836e78bf8a3-research-subagent-read-scope.md
---

# v0.4 — agup as Docker-sandbox bootstrapper

## Scope

agup makes a client work **out of the box** in a Docker-style disposable sandbox. **Claude Code ONLY for now** (Codex/Gemini sandbox → later). "Sandbox" = Docker disposable env, client-agnostic — NOT any client's built-in sandbox mode.

## Goal

Minimal image + Claude CLI + agup + `$AGENTS_HOME` + **injected `ANTHROPIC_API_KEY`** → `agup sync` → spawn agent → confirm it loads instructions/rules/subagents and reads in-project rules.

## Crux — read-scope under sandboxing

This is where the read-scope constraint that v0.3 could ignore actually bites. In a sandbox, subagent file-reads are workspace/cwd-scoped:
- Gemini `read_file` workspace-locks (`--include-directories` broken for reads, #13669).
- Claude sandbox-strict → EPERM outside project (#29013); subagents denied external Read (#56686).
- Codex sandbox restricts writes not reads → still reads global.

Evidence: `1836e78bf8a3-research-subagent-read-scope.md`. **Contrast with v0.3:** locally, a spawned Claude subagent read global paths fine (live-tested) — the constraint is sandbox-specific. So in a sandbox, rules must be reachable **inside the workspace** → this is where in-project delivery earns its place.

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
