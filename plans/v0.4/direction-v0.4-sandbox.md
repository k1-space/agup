---
date: 2026-07-07
status: SUPERSEDED 2026-07-10 — see banner below
relates: 1836e78bf8a3-direction-reframe-sandbox-bootstrap.md, ../v0.3/1836e78bf8a3-research-subagent-read-scope.md
---

> **SUPERSEDED 2026-07-10.** This doc's read-scope argument (below) rests on "v0.3 already
> delivers rules + subagents local, in the workspace, for all agents." That never shipped: v0.3
> shipped **global-only** on 2026-07-08 (`../v0.3/impl-notes-agup-v0-3-global-only.md`,
> `../v0.3/prd-agup-v0-3-global-only.md`) because the local-first probes behind it were refuted.
> README confirms global-only is the current reality (no `--local`, no in-project delivery).
>
> That reopens, not dissolves, the hazard this doc waves off: `../v0.3/1836e78bf8a3-research-subagent-read-scope.md`
> found Claude/Gemini subagents can't reliably read paths outside their workspace — and the
> global-only impl-notes explicitly punt that finding to v0.4 ("a v0.4 sandbox concern, not a
> delivery constraint") rather than resolving it. Global-only delivery puts rules in
> `~/.claude/rules/*.md` etc., outside a sandboxed project workspace — the opposite of what this
> doc assumes.
>
> The technical direction below needs re-deriving from the global-only reality before v0.4 work
> resumes; kept here as historical context, not current direction.

# v0.4 — agup as Docker-sandbox bootstrapper

## Scope

agup makes a client work **out of the box** in a Docker-style disposable sandbox. **Claude Code ONLY for now** (Codex/Gemini sandbox → later). "Sandbox" = Docker disposable env, client-agnostic — NOT any client's built-in sandbox mode.

## Goal

Minimal image + Claude CLI + agup + `$AGENTS_HOME` + **injected `ANTHROPIC_API_KEY`** → `agup sync` → spawn agent → confirm it loads instructions/rules/subagents and reads in-project rules.

## Read-scope — [SUPERSEDED] assumed dissolved by a v0.3 local-first model that never shipped

> **[Superseded — the premise below never shipped.]** This section's claim that v0.3 delivers
> rules + subagents *local for all agents* is false: v0.3 shipped **global-only** (see top
> banner). The read-scope hazard is **reopened, not dissolved.**

The argument here **assumed** v0.3 would deliver rules + subagents **local (in the workspace) for all agents** — so that nothing would be read from outside the workspace and the sandbox's one new hazard (**Claude losing global-read**: sandbox-strict → EPERM outside project, #29013/#56686; Gemini/Codex mode-independent) would never fire, making sandbox = project = workspace. That local model **never shipped** (global-only did), so this dissolution does not hold. The cited evidence that the hazard is real still stands: `../v0.3/1836e78bf8a3-research-subagent-read-scope.md`.

That framing then concluded v0.4 was *not* a read-scope battle — just "**run the v0.3 local model in a Docker box** + inject auth + place the global structure file." Since the local model never shipped, that conclusion collapses too: v0.4 must re-derive read-scope under **global-only** delivery. **Auth** remains a real crux regardless.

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
