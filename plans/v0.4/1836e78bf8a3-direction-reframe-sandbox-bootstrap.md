---
session: 310384e7-a206-4a28-a642-1836e78bf8a3
timestamp: 2026-07-07
status: SUPERSEDED 2026-07-10 — see banner below
relates: 7ef660000717-prd-v0-3-direction.md, 8de8376b94da-prd-v0-3-agent-surface-parity.md, 1836e78bf8a3-research-subagent-read-scope.md
---

> **SUPERSEDED 2026-07-10.** Written 2026-07-07 on the assumption that `agup sync --local`
> (project-level rule/subagent delivery) "already works" and is load-bearing for sandbox
> read-scope. Local-first delivery never shipped: v0.3 shipped **global-only** on 2026-07-08
> (`../v0.3/impl-notes-agup-v0-3-global-only.md`), `--local`/`sync-local.ts` were never merged,
> and README describes global-only delivery only. The "Confirmed decisions" and "Two target
> contexts" sections below are stale wherever they cite `--local` as shipped or load-bearing.
>
> The subagent read-scope research this doc leans on
> (`../v0.3/1836e78bf8a3-research-subagent-read-scope.md`) is still valid evidence, but its
> mitigation (project-local rule delivery) is not the shipped model — v0.3's global-only
> impl-notes explicitly defer that read-scope question to v0.4 rather than resolving it. Kept
> here as historical context; the sandbox direction needs re-deriving from the global-only
> reality before v0.4 work resumes.

# agup purpose reframe — client-agnostic Docker-sandbox bootstrapper + local per-project scaffolder

## Reframed purpose (operator's own framing, 2026-07-07)

agup = **bootstrap the canonical agent instructions onto a target, client-agnostic.** Adapter
registry (`CLAUDE/CODEX/GEMINI`) is the seam; a new client tomorrow = a new adapter, same
pipeline. Two modes = two scopes:
- `agup sync` (global) = **machine-level bootstrap**.
- `agup sync --local` (**proposed; never shipped** — see banner) = **project-level scaffold**.

## Two target contexts

1. **Docker-style sandbox — the preferred default.** Agent work *should* run in a disposable
   environment. agup must make a client work **out of the box** there. "Sandbox" here means
   **Docker-style disposable env ONLY** — explicitly NOT the client's built-in sandbox mode
   (not all clients have one; they differ in API/permissions). Docker is the client-agnostic
   common denominator.
2. **Local machine, non-sandboxable projects — the exception, and the CURRENT primary usage.**
   Some projects can't run in a sandbox → run clients manually, per project. agup must scaffold
   at project level here. ~~**Already works** (`sync` + `--local`)~~ — **`--local` never shipped** (only global `sync` did; see banner).

## Confirmed decisions

- Sandbox = Docker-style disposable env, client-agnostic. Not built-in client sandbox.
- *(never shipped — see banner)* `--local` was to be **load-bearing**, re-founded on **subagent file-read scope under sandboxing**
  (NOT path-scoping): Gemini `read_file` workspace-locks; Claude subagents can't reliably read
  outside the project; only Codex reads global. → rules must live **in-project** for
  read-by-reference. Source: `1836e78bf8a3-research-subagent-read-scope.md`.
- **Read-by-reference design** (no baking/injecting): coordinator hands each subagent an
  in-project rule path; one line in global instructions tells it to. Rules stay plain files.

## Decisions settled (2026-07-07)

1. **Auth: API-key injection IS acceptable** as "out of the box." Sandbox images inject
   ANTHROPIC/OPENAI/GEMINI keys (or Vertex). This unblocks Goal A per client — the smoke test
   assumes injected keys, not interactive login. (Claude OAuth keychain + Gemini free-tier can't
   auth non-interactively anyway — see headless-auth memory.)
2. **Scope: v0.3 stays "agent-surface parity" — UNCHANGED.** The Docker-sandbox-bootstrap goal
   is a **separate track** (post-v0.3 / its own initiative), NOT folded into v0.3.

## Next steps (next session)

1. **Research + verify** the per-client **non-interactive auth contract** for a Docker sandbox,
   then a **Docker smoke test per client**: minimal image + client CLI + agup + `$AGENTS_HOME`
   + injected auth → `agup sync` → spawn an agent → confirm it loads instructions/rules/subagents
   and can read in-project rules. **Auth is the crux** — a client that can't auth
   non-interactively can't work out-of-the-box.
2. **Redefine the PRD** around the reframed purpose (both contexts) once the auth + scope
   decisions above land.

## Prior work still valid (inputs to the redefinition)

- Subagent discovery/scopes per tool: `1836e78bf8a3-research-agent-loading-scopes.md`.
- Subagent read-scope (was framed as the `--local` foundation; `--local` never shipped): `1836e78bf8a3-research-subagent-read-scope.md`.
- Tool-behavior verdicts: `021eb422b5fd-verification-report.md`.
- Existing PRD (agent-surface parity) — to be reconciled with this reframe:
  `8de8376b94da-prd-v0-3-agent-surface-parity.md`.
