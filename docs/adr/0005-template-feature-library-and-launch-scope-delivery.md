---
status: accepted
date: 2026-07-19
---

# ADR 0005 — Template/feature library in config-agents; sandbox delivered at launch scope

Outcome of the agup-scaffolding grilling session. Companions: `plans/26-07-19-boundary-first-rooms.md` (roadmap updated), glossary in `CONTEXT.md`, research note `~/Researches/26-07-19-agent-cli-secrets-handling.md`.

**Decision.** config-agents holds only general, committable building material: `templates/` (starting points, instantiated once per project — may carry write scope + key-slot templates), `features/` (composable add-ons: rules, instructions, subagents, toolchain references, detect rules), and `toolchains/`, the sole place hosts/write-path fragments exist, each bundled with the guard that makes it safe to open (e.g. pnpm `minimumReleaseAge`). A template or feature naming a host inline is a validation error. Per-project instantiation is `.agents/sandbox.yaml`: project-local, never committed (`.git/info/exclude`), write-denied to agents by the Invariant Core. The verb pair follows the npm/vite idiom: `agup create <template> [dir]` scaffolds `sandbox.yaml` once; `agup add <feature>… [dir]` layers on — both scope-blind and convergent. Instructions deliver as nested lazy CLAUDE.md at the apply dir; subagents and settings fragments fan to the project root (verified: Claude Code reads no nested settings/agents). Claude delivery is a generated `.agents/claude.settings.json` passed by the launcher as `claude --settings …` — the only scope that honors credential masking; `settings.local.json` stays Claude-owned (runtime approvals live there). Key slots: `name` + `source` address (`keychain:` | `env:`; schemes extensible) + `mode` — `mask` (sandbox proxy injects the real value only toward the slot's injectHosts; the process never holds it), `setup` (value exists only while booting services, stripped before the agent phase — Codex-cloud pattern), `plain` (discouraged escape hatch). agup is a library under a thin CLI; every command non-interactive with `--json`; sancla consumes one launch-manifest call (artifact path, slots, services). Agents propose in-room via read-only `list` / `detect` / dry-run and hand over the exact command; applying happens outside the walls — the sandbox itself enforces the propose/apply split. `agup check` is the preflight gate: sandbox current, sources resolvable (presence, never values), services reachable, degradations named.

**Principles (ratified).** P1 security is the floor, DX the goal above it — never through it. P2 native reality only; nothing built on undocumented behavior. P3 one canonical source per fact; everything delivered is regenerable. P4 grow by data (new template/feature), not code (new verb). P5 plug only proven seams (per-agent translators, per-world runtimes). P6 degradation is always named, never silent. P7 names come from the user's existing vocabulary — ecosystem terms first (sandbox from the CLIs, template/feature from vite/devcontainers, mode from Claude Code settings), inventions never; metaphors stay in design docs.

**Why.** Verified facts eliminated the alternatives. `settings.local.json` is Claude's own runtime write surface and ignores masking — it cannot be an agup-owned target. Nested `.claude/settings.json` / `.claude/agents/` are not read. Sandbox arrays only union across scopes — narrowing is impossible, so walls must arrive from a trusted scope (`--settings`). Worktrees resolve settings to the main checkout natively, killing the symlink duty. Claude Code has no default `.env` protection ("no built-in credential deny list") — the Invariant Core seal carries that weight.

**Consequences.** `agup sync` unchanged, global only. The launcher becomes the door for sandbox-enforced sessions; bare `claude` = Invariant Core only (the one degradation agup cannot report at runtime). Workflow: spec → tickets → planning skill emits the one-time `agup create`/`add` command → user applies → new session → `agup check` gates the loop. v1 non-goals: Codex/Gemini translators (format neutral, degradation reporting reserved), container runtime (v2 — `services:` + `setup` mode already shaped for it), selective `.env` encryption (heyflow homework, separate track), role-scoped sandboxes, any LLM inside agup, worktree machinery. Opens: empirical test that a `--settings` artifact merges sandbox walls as documented; lefthook/rtk denial diagnosis (rooms roadmap step 1) still gates the first real sandbox; confirm the mask proxy is active in solo runs. `projects/…/overrides/claude.md` retires into the template/feature model; `policy/matrix.yaml` is distilled to `policy/inventory.yaml` (boundary feedstock + risky capabilities, each answered by mechanism) — an interim artifact the spec finalizes.

## Update — aligned with the lean use-case model (2026-07-19)

Phase-0 hand-proof done (`.tmp/agup-scaffolding/`) and the use-case model simplified with the user. Deltas that bind this ADR (P1–P7 stand; this is an amendment, not a reversal):

- **Sandbox is the default and always on.** Every agent runs sandboxed whatever the tool; bare `claude` / Open World is a rare human-chosen exception, not a co-equal runtime. The runtimes are delivery targets for one wall definition. **The sandbox IS production** (laptop or remote).
- **No "project case" axis.** "Existing project" vs "from scratch", production vs hobby — not discrete cases. One general fence + per-job additions; the job's context sets wall height/strictness.
- **The one split that matters is presence:** human-in-the-loop vs automated. Same walls.
- **Generality is a top factor:** the security floor stays agent-neutral (Cursor/Claude/Codex/Gemini) so a team can adopt one baseline.
- **Setup security best-practices are a separate role, owned by the setup skill** (fine-grained token, credentials, firewall/CORS) — not the agent's runtime decision.
- **Phase-0 findings** (resolves this ADR's two open items — mask-in-solo and `--settings` merge): **C1** walls merge onto the core (don't replace) and **C2** a masked key works end-to-end in a solo run, both CONFIRMED. Two reconciliations: **A3** — the legacy name-pattern secret-scrub must STAND DOWN under the sandbox (it wipes masked keys); **A4** — `Bash(...)` command-name denies are inert under the sandbox, so Core protections must live in the walls / server-side.

Source of truth for use cases: `.tmp/agup-scaffolding/use-cases.md`; findings: `findings.md`; change register: `adaptations.md`. Full fold of these into the ADR body happens when the spec is written.

## Update — delivery sequenced into two iterations (2026-07-21)

The `create`/`add` verbs (F7) and the library kinds are **unchanged**; delivery is now **sequenced into two
iterations**, mapping onto the security-first / DX-on-top priority (decisions.md §6):

- **Iteration 1 — the security wall.** `agup create` + **toolchains** generate the sandbox (write scope /
  hosts / keys) — the boundary, plus the baseline DX that keeps a job from stalling. This is the
  load-bearing security surface; ship and prove it first. Templates carry write scope + key slots;
  toolchains carry hosts + guards.
- **Iteration 2 — the agent / DX layer.** `agup add` + **features** inject per-project agent config
  (subagents, rules, instructions) on top, chosen by the project and the agent picked. Additive and
  **cannot widen the boundary** — features carry no write scope and no keys — so they safely layer second.

Rationale: the wall is security-critical and must be correct before behavior layers on it; features are
safe-to-layer by construction. I1 and I2 are **separate spec tracks**. (v1 previously listed `create`/`add`
together; this sequences them, it does not reverse anything.)
