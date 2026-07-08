---
date: 26-07-07
source-artifacts:
  - discover-brief: none
  - research: 4a0a9caf1c79-research-agup-v0-3-realign.md (+ 4a0a9caf1c79-research-addendum-restored.md)
  - spike: none
  - direction: 7ef660000717-prd-v0-3-direction.md; direction-v0.3.md (local-first, settled)
  - verification: 021eb422b5fd-verification-report.md
  - read-scope: 1836e78bf8a3-research-subagent-read-scope.md
  - story: ../stories/story-agup-agents-sync.md (GH #31)
status: reviewed
next: write-epic
confidence: high
reviewer-iterations: 4
---

# PRD: agup v0.3 — agent-surface parity + local-first delivery

> **⚠ REVERSED 2026-07-08 — local-first is DROPPED; v0.3 is GLOBAL-ONLY.** This PRD's delivery-model
> sections below (esp. "Delivery model — local-first", D6, D9, X3, FR14-16, O5/O7) are **superseded** by
> the corrected epic (`plans/epic-agup-v0-3-agent-surface-parity.md`). Refuted premises: X3 "Codex
> `.codex/agents/` inert" (false — docs+live test) and the D6 subagent read-scope basis (a v0.4
> sandbox concern, deferred). Doc-confirmed ground truth: all three CLIs load subagents from a global
> user dir (`~/.claude/agents/`, `~/.codex/agents/`, `~/.gemini/agents/`); rules reach subagents via the
> auto-injected global instruction file. Read sections below as historical context only; the epic is the
> source of truth. Deep prose cleanup tracked by `stale-knowledge-cleanup` (#52).

## Goal

Make `agup` sync one canonical source into every covered configuration surface of all three targeted CLIs — Claude Code, Codex, Gemini — so that editing one file updates every agent in each tool's native format, with no hand-maintained tool-config file left behind. v0.3 adds the headline missing surface (**subagents**) and adopts a **local-first delivery model**: rules + subagents are delivered into the project **workspace** (the one carrier every spawned subagent can read on all three tools — except Codex subagents, which stay global because local `.codex/agents/` is inert, D9), while the main structure file + settings stay **global** (auto-injected to the main agent, per-agent tuned). Audience is K1's personal infra: the repo is public but optimizes for one operator's workflow, so pragmatic cuts are allowed.

## Delivery model — local-first (settled)

Two layers, split by who reads them:

| layer | contents | where | who reads it |
|---|---|---|---|
| **global** | main structure file + settings (per-agent tuned) | `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`, `~/.gemini/GEMINI.md` + settings files | **main** agent, auto-injected |
| **local** | rules + subagents | project workspace (`.claude/rules/`, `.claude/agents/`, `.gemini/agents/`, `AGENTS.md`, `GEMINI.md`) | **subagents** (read by reference) + main agent (auto-load) |

- **Rules + subagents go local for all agents** — not a Gemini-only fallback. Local is the single carrier every spawned subagent can read (Gemini's `read_file` workspace-lock is satisfied inside the workspace; Claude reads it locally; Codex reads it always). Choosing it *uniformly*, even where global-read works, **dissolves the sandbox read-scope problem** and makes v0.3-local ≡ v0.4-sandbox (sandbox = project = workspace). Evidence table below.
- **Subagents are local-only.** There is no global `~/.claude/agents/` / `~/.gemini/agents/` sync — the workspace is the sole delivery target for Claude and Gemini subagents.
- **Codex subagent exception.** Local `.codex/agents/` is **inert** (X3, `NO_SUCH_AGENT`) — the one surface that cannot go local. Codex subagents stay **global** (`~/.codex/agents/*.toml`) with a reported disclaimer.
- **Settings stay global** (per-agent tuned) — removes any need to verify project-level settings support (esp. Codex `config.toml`).
- **Disclaimer output** after sync — per-agent, lists what is unsupported/inert/routed-elsewhere among the surfaces **that run processes** (FR18); never silent.
- **Selector** — extend the existing `--agent` flag to choose which agents to scaffold; a capability gate auto-skips unsupported surfaces and reports them.

### Evidence — who can read a global rule by reference

| agent | reads global by ref? | basis |
|---|---|---|
| Claude | ✓ local / ✗ sandbox | live-tested subagent Read of `~/.config/agents/…` + `~/.claude/CLAUDE.md` (local); sandbox → EPERM (#29013/#56686) |
| Codex | ✓ always | seatbelt restricts writes not reads |
| Gemini | ✗ always | `read_file` workspace-lock (#13669) |

Local is the only carrier readable by every subagent → deliver there uniformly.

### Layering maps to agup source

- `base/instructions.md` → global main structure (general guidance + the delegation pointer: *"When you delegate, point the subagent at the relevant local rule file path and act against it."*).
- `<agent>/instructions.md`, `<agent>/settings.*` → per-agent global tuning.
- `base/rules/`, `base/subagents/` → **local** (workspace).

## Success Metrics

| Metric | Baseline (v0.2) | Target (v0.3) | How measured |
|---|---|---|---|
| Hand-maintained tool-config files across covered surfaces (instructions, rules, settings, subagents) × 3 agents | subagents hand-materialized in every tool dir; settings hand-kept for Codex+Gemini | **0** | After the first v0.3 sync **adopts** (overwrites) the hand-materialized files at managed names, every covered file in a target dir is either agup-managed (in `managed-files.json`) or explicitly foreign-and-untouched. No canonical surface requires manual per-tool edits. |
| Edits to propagate one subagent change to all deliverable tools | N (one manual edit per tool) | **1** canonical edit, **2** commands | Edit one `base/subagents/*.md`; run `agup sync` (writes Codex subagents, global) **and** `agup sync --local` (writes Claude+Gemini subagents, workspace); all deliverable tool agent files reflect the change in native format. Two commands because the surfaces split by scope — global vs workspace — not a per-tool edit. |
| Idempotent re-run writes | n/a | **0** agup-caused writes on unchanged source | `agup sync` / `agup sync --local` twice → second run reports `changed: 0`. Excludes Gemini's own self-migration of deprecated `settings.json` keys (G4, leaves `.orig`) — that is a tool-side rewrite outside agup's managed diff and does not count against this metric; agup emits 2-space to avoid contributing churn (FR11). |
| Silent content-loss / silent-drop conditions that warn | 0 (override-shadow + byte-budget silent; inert surfaces silent) | **all known** (Codex override-shadow, per-file 32 KiB, Codex-local-subagent inert) | Construct each condition; assert `agup sync` emits a warning/disclaimer action. |
| Research unknowns closed by observed behavior before ship | — | **100%** | Every decision cites a verification verdict (021eb422b5fd), a read-scope verdict (1836e78bf8a3), or an explicit deferred/low-stakes residual. |

## Problem Statement

Three drivers, all evidence-backed (verification report 021eb422b5fd, read-scope research 1836e78bf8a3, CLIs Claude 2.1.202 / codex 0.142.5 / Gemini 0.46.0):

1. **Subagents are unmanaged.** Tool agent dirs hold static hand-materialized copies with no regeneration path. `agup sync` covers instructions, rules, and settings but not subagents (`grep -rni subagent src/` → 0 hits). Editing a subagent means hand-editing every tool's dir in every tool's format.
2. **Shipped v0.2 adapter premises drifted.** Research found: the Gemini subagent premise was wrong (Gemini reads md+YAML with a **strict** Zod schema, not "name+description only"); Codex silently truncates any single AGENTS.md file past 32768 B; Gemini now resolves `@import` (the "inline only" premise is stale); Codex `config.toml` and Gemini `settings.json` both exist and are safe to co-manage (the "only Claude has JSON settings" premise is dead); the local-sync premise was "Claude path-scoping is broken" — actually **path-scoping is absent on every tool**, and the real justification is **subagent read-scope**: only a workspace-local carrier is readable by every tool's spawned subagent (1836e78bf8a3).
3. **Sync can silently lose or drop content.** A Codex `~/.codex/AGENTS.override.md` **fully replaces** (not merges) the symlinked `AGENTS.md`; the 32 KiB per-file budget truncates **silently**; and a surface that is tool-inert (Codex local subagents, X3) would ship files that never load with zero operator signal. All three defeat a successful-looking sync.

## Approach

Keep the existing **compose → cache → symlink-per-adapter** pipeline for the global main-structure surface, and the **materialize-in-place** pipeline (Claude settings deep-merge precedent) for everything written into a target dir. The pipeline is the product: it automates the heavy lifting, and a composed/inlined variant is required regardless because Codex resolves no `@import`s. Extend, don't replace:

- **Extend the `AgentAdapter` seam** (`src/lib/adapter.ts`) with subagent path + transform functions per surface, nullable where the tool does not support the surface. Subagent targets are **local** (workspace) for Claude + Gemini; Codex subagent target is **global** (`~/.codex/agents/`) because local is inert (X3).
- **Model subagent + local-rule + settings output on the existing "materialize, not symlink" precedent** — Claude settings deep-merge (`sync.ts:122-138`) is the template: write-in-place, manifest-tracked, idempotent via `writeFileIfChanged`.
- **Per-adapter key-stripping is mandatory, not cosmetic** — Gemini rejects a whole agent on one unknown key, so the canonical→Gemini transform emits only recognized keys.
- **Guardrails + disclaimers are a feature** — sync warns whenever a tool-side mechanism would silently defeat it, and reports every surface it routed elsewhere or skipped (Codex-local-subagent inert).

**Rejected: shared-AGENTS.md + shims.** Codex resolves no imports (needs a composed variant anyway), and Claude has no native AGENTS.md support (issue #6235 open), so a shim architecture is asymmetric and buys nothing over the existing per-adapter compose.

## Design Decisions

Locked in the direction snapshots (D1–D8 from the original direction; D6 re-settled + D9 added by the local-first direction), each carrying its verification verdict.

| # | Decision | Verdict / rationale |
|---|---|---|
| D1 | Goal = full agent-surface parity (instructions, rules, settings, subagents), realigned to 2026-07 reality | Agents sync is the headline; realignment is the foundation. |
| D2 | Audience = K1 personal infra; pragmatic cuts allowed | Repo public, optimizes for own workflow. |
| D3 | Keep compose→cache→symlink per adapter for global structure; shared-AGENTS.md + shims **rejected** | Reaffirmed: Codex resolves no imports, Claude no native AGENTS.md. |
| D4 | Settings full parity — manage Gemini `settings.json` + Codex `config.toml` like Claude's, **global-only** | **CONFIRMED, flag cleared.** Codex does format-preserving surgical TOML edits + tolerates unknown keys (X5); Gemini deep-merges via `comment-json`, retains unknown keys (G4). Global-only removes any project-settings-support unknown. |
| D5 | Memory surface (`~/.claude/agent-memory/`) deferred, watched | Runtime state, not materialized config. |
| D6 | **Local-first delivery (re-settled).** Rules + subagents → workspace for all agents; global = main structure + settings only. | **JUSTIFIED by subagent read-scope**, not path-scoping. Only a workspace-local carrier is readable by every tool's spawned subagent (Claude ✓local/✗sandbox, Codex ✓always, Gemini ✗always — 1836e78bf8a3). Choosing local uniformly dissolves the v0.4 sandbox read-scope problem. Carriers: Claude `.claude/rules/`+`.claude/agents/` (auto-load, proven live C1), Codex `AGENTS.md`, Gemini `GEMINI.md`+`.gemini/agents/`. |
| D7 | Guardrails are a feature: warn when a tool-side mechanism silently defeats sync | **CONFIRMED with teeth.** (X1) `AGENTS.override.md` fully replaces symlinked `AGENTS.md`; (X2) `project_doc_max_bytes` = 32768 B **per-file**, truncation silent. |
| D8 | Vocabulary: adopt **"subagent"** for the synced artifact; canonical dir = **`base/subagents/`** | ADR 0002 fixes "agent" = target CLI, so the spawn-able artifact needs its own term. Needs ADR 0003 + CONTEXT.md glossary entry. |
| D9 | **Codex-subagent exception + disclaimer output.** Codex local subagents are inert (X3) → route Codex subagents to global `~/.codex/agents/` and report it; emit a per-agent disclaimer for every unsupported/inert/routed surface after sync. | Local `.codex/agents/` = `NO_SUCH_AGENT` in 0.142.5 (X3). A silent inert-file ship is the exact failure O3 exists to prevent. |

### Verified tool behavior feeding these decisions

- **Subagent frontmatter strictness** (the sharpest divergence): Claude ignores unknown keys and loads (C2); Codex tolerates unknown keys silently (X5); **Gemini rejects the whole agent** on any unknown key / wrong type / missing `description` — Zod `.strict()` (G1). Authoritative Gemini schema (G5): `name` slug `^[a-z0-9-_]+$`, `description` required non-empty, `kind` optional literal `local|remote`, `tools[]` ⊂ builtin/MCP allowlist, `model`/`temperature`/`max_turns`/`timeout_mins`/`display_name`/`mcp_servers` optional. Exact field is `timeout_mins`.
- **Subagent read-scope** (why local): a live Claude subagent **can** Read global paths in local/non-sandbox mode (refuting the "Claude subagents can't read outside project" premise — that is a *sandbox* constraint only, EPERM #29013/#56686); Codex reads global always (seatbelt restricts writes not reads); Gemini `read_file` **workspace-locks always** (#13669). Only workspace-local is readable by all three → uniform local delivery (1836e78bf8a3).

### Canonical subagent input schema

The transforms all key off one canonical shape. A `base/subagents/*.md` file is Claude-shaped markdown: YAML frontmatter + a body that is the system prompt.

- **Required:** `name` (slug `^[a-z0-9-_]+$`, so it survives Gemini validation unchanged), `description` (non-empty).
- **Optional, consumed by transforms:** `effort` (Claude-shaped), `codex-effort` (per-tool override for Codex's `model_reasoning_effort`), `codex-model` (Codex `model` override), `model`, `tools[]`, `kind`, `temperature`, `max_turns`, `timeout_mins`, `display_name`, `mcp_servers`.
- **Effort is Claude-shaped at canonical.** The two `codex-*` keys are the escape hatch for Codex's divergent enums (mirrors the existing `codex-model` override pattern). Codex reasoning effort = `codex-effort` if present, else `effort`; set `codex-effort` for any Codex-specific value (`none`/`minimal`) or when `effort` holds a Claude-only value (`max`/integer) that Codex rejects. See FR5 for what happens when the resolved value is out-of-set for a target.
- Any other key is legal in canonical (Claude tolerates it) but each adapter **projects to its own recognized subset** — Gemini drops everything outside its allowlist; Codex maps `effort`/`codex-effort`/`codex-model` and carries the rest into TOML; Claude keeps all.
- **Per-subagent reasoning effort** — shipped, enums differ: Claude `effort` ∈ `{low,medium,high,xhigh,max,int}`, **validated + graceful** (resolves #31536, `xhigh` accepted); Codex `model_reasoning_effort` ∈ `{none,minimal,low,medium,high,xhigh}`, **not locally validated** — a bad value ships to the API and fails at call, so agup must validate before writing.
- **`@import`**: Claude `@/abs` and Gemini `@./rel`+`@/abs` both resolve inline with zero approval friction (C5, G2); Codex resolves none (D3). Max nesting depth open (non-blocking).
- **Project rule carriers**: Claude `.claude/rules/*.md` auto-scan (proven live, C1 correction) + project/nested `CLAUDE.md`; Codex project/nested `AGENTS.md`; Gemini project/nested `GEMINI.md` or `context.fileName`→AGENTS.md (additive). No tool has per-**glob** scoping (`globs:`/`applyTo:` inert).
- **Settings-write safety**: Codex `config.toml` = surgical, comment/order-preserving, unknown keys survive; `codex exec` never writes config (X5). Gemini `settings.json` = deep-merge via `comment-json`, retains unknown keys, but normalizes to 2-space on any write and may migrate its own deprecated keys leaving `.orig` (G4).
- **Subagent discovery scope**: Codex is personal-only (`~/.codex/agents/*.toml`); **project `.codex/agents/` is inert** in 0.142.5 (X3).

### Ownership contract: managed vs foreign targets

The engine needs a precise rule for what it may overwrite, because the v0.2 baseline (hand-materialized subagent copies already sitting in the tool dirs) must be reachable to zero.

- **Managed target** = a file whose basename matches a canonical source projected to that tool (a `base/subagents/<slug>.md` → Claude `<slug>.md`, Codex `<slug>.toml`, Gemini `<slug>.md`; likewise the instruction/rule/settings targets already managed today). agup **owns these names**: it creates them, and on any sync it **overwrites** them to the generated content (idempotently — `writeFileIfChanged` no-ops when byte-identical). This is **adoption**: on the first v0.3 sync, an existing hand-materialized file at a managed name is overwritten by the generated one — that is how Success Metric 1 reaches 0. The canonical source is authoritative; a hand-materialized copy at a managed name is by definition stale.
- **Foreign target** = any other file in a target dir — one with **no matching canonical source**. These are **never touched**.
- **Adoption needs no `--force`.** Subagents (and local rules) are materialized **regular files**, not symlinks, so the foreign-symlink guard (`sync.ts:98-105`, which bails only when a *symlink* target points elsewhere) does not fire on them. A stale hand-materialized regular file at a managed name — even one not yet in the manifest — is adopted (overwritten to generated content) by a plain `sync` run. `--force` is reserved for the symlink-redirect case, not for regular-file adoption.
- **Settings targets are managed, not foreign.** A pre-existing user `settings.json`/`config.toml` is a managed target: agup merges into it (patch-wins on managed keys) and records it in the manifest. "Never touched" applies only to files with no canonical counterpart.
- Every managed write is recorded in `managed-files.json`.

## Non-Goals / Out of Scope

- Shared-AGENTS.md architecture / shims (D3, rejected).
- Skills, hooks, commands, workflows, MCP, memory sync — cross-agent now, still deferred (incl. `~/.claude/agent-memory/`, D5).
- Cursor / opencode adapters (follow-up story).
- `settings-local` scope (settings are global-only, D4).
- Subagent **content** changes — the role agents' bodies are inputs, not part of this work.
- **Global** subagent delivery for Claude/Gemini — subagents are local-only (D6); only Codex subagents live global (D9 exception).
- Codex **local** subagents — tool-inert (X3), routed to global + disclaimed, never shipped local.
- Codex 32 KiB auto-split — v0.3 is warn-only (see Open Questions).
- Docker-sandbox bootstrapping — v0.4, Claude-only.

## Technical Context

- **Stack:** TypeScript on **Bun** (`bun 1.3.14`), compiled to a single binary (`bun build src/cli.ts --compile --outfile bin/agup`). Tests via `bun:test`. Gate: `bun run check` = `format:check && lint && typecheck && test` (`package.json:6-16`). Lint bans `as` casts (`.oxlintrc.json:4`); tsconfig is `strict` + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`.
- **Adapter seam** (`src/lib/adapter.ts:1-12`): `AgentAdapter` is a pure path-fn descriptor + one `loadingStrategy: "reference" | "inline"` flag. Fields nullable per surface (`extensionInstructionsPath`, `agentRulesDir`, `settingsSource`, `settingsTarget`). Registry `ADAPTERS = [CLAUDE, CODEX, GEMINI]` (`:53`). Claude = reference (emits `@/abs` imports); Codex + Gemini = inline (paste bodies). **No subagent field exists today** — greenfield.
- **Sync engine** (`src/lib/sync.ts`): `runSync(config)` filters `ADAPTERS` by `config.agents`, loops `syncAgent` (`:61-139`) = compose→cache→symlink. Foreign-symlink guard bails an adapter if its target symlink points elsewhere and `!force` (`:98-105`). Dry-run pushes action strings, writes nothing (`:107-109`). Settings deep-merge (`:122-138`) is the sole **materialize-not-symlink** surface, Claude-only today (Codex/Gemini `settingsSource/Target` return null, `adapter.ts:36-37,49-50`).
- **FS primitives** (`src/lib/fs.ts`): `deepMergeJson` (`:46-65`, patch wins, arrays = order-preserving set-union, scalars overwrite); `writeFileIfChanged` (`:71-79`, byte-identical → no-op, source of idempotency); `ensureSymlink` (`:81-95`); `parseJsonObject` + typed `ParseError`.
- **Canonical source** — `$AGENTS_HOME` (default `~/.config/agents`, `src/lib/agents-home.ts:4-9`), **not** checked into the repo; tests synthesize it in temp dirs. Layout (`README.md:77-92`): `base/{instructions.md, rules/}`, `<agent>/{instructions.md, rules/, settings.json}`. Rules are md + optional YAML frontmatter (`name, description, globs, agents`; `src/lib/rule.ts:1-6`, `providers:` deprecated alias). agup **never writes back** to this tree (`CONTEXT.md:17-18`). `base/subagents/` does not exist yet.
- **Rule fan-out**: `syncAgent` filters each rule by `meta.agents` (`sync.ts:77-84`) — no `agents` → every adapter; else only listed ones.
- **CLI** (`src/cli.ts`, `src/commands/sync.ts`): hand-rolled `switch` on `argv[2]`, no arg lib. Flags: `--dry-run`, `--force`, `--local`, `--home`, `--project`, `--agent`. Global mode → `runSync`; `--local` → `syncLocal` (`src/lib/sync-local.ts`) copies rules into `<project>/.claude/rules/` as `agup-<stem>.md`, git-excludes `agup-*`, sentinel-gated. Manifest = `managed-files.json` under `stateDir` (default `~/.local/state/agup`), dedup-append (`src/lib/manifest.ts`).
- **Annotations** (ADR 0001): zero-token HTML comments — `<!-- agup:composed -->` sentinel, `<!-- agup:provenance -->`, `<!-- agup:block-begin/end -->` (`src/lib/compose.ts:3-5`).
- **Vocabulary** (ADR 0002): "agent" = a targeted CLI. `CONTEXT.md:24` forbids naming a source file `AGENTS.md` (reserved for Codex's **output** symlink). D8's "subagent" term is new and needs ADR 0003.
- **Tests** (`tests/` mirrors `src/`): real-fs temp dirs via `mkdtempSync` + `Symbol.dispose` (`using fix = useFixture()`, `tests/lib/sync.test.ts:17-45`), assert observable outputs. Rubric `.claude/standards/tests.md` (TST-1..22).

## Functional Requirements

Grouped by objective. O1 = subagent delivery; O2 = adapter realignment; O3 = guardrails; O4 = settings (global); O5 = local delivery model; O6 = cleanup; O7 = disclaimer output; D8 = vocabulary.

### O1 — Subagent delivery (local-first, Codex-global exception)

1. Subagent delivery splits by scope, one command per scope:
   - **`agup sync --local`** materializes every `base/subagents/*.md` into the **workspace** agent dir of each supporting tool in native format — Claude `.claude/agents/`, Gemini `.gemini/agents/` — following the ownership contract (managed targets, including any v0.2 hand-materialized file at a managed name, are created/overwritten; foreign files untouched; manifest-tracked, idempotent, dry-run visible). It does **not** write Codex subagents; it **reports** that Codex subagents are inert locally (X3) and are delivered by the global run (O7).
   - **`agup sync`** (global) writes Codex subagents to **global** `~/.codex/agents/*.toml` (the D9 exception, since local is inert), alongside the other global surfaces (main structure + settings). It does **not** write Claude/Gemini subagents — those are local-only.
   - There is no global Claude/Gemini subagent delivery, and no local Codex subagent delivery.
2. **Claude** output: the markdown copied unchanged (after the FR5 effort gate) into the workspace `.claude/agents/` (unknown frontmatter keys tolerated, C2).
3. **Codex** output (global): TOML into `~/.codex/agents/*.toml` with `name`, `description`, `developer_instructions` (the markdown body), `(codex-effort ?? effort)`→`model_reasoning_effort`, `(codex-model ?? model)`→`model`. *(Field names sourced from the realign research — Codex subagents docs, marked "still valid, no work" — NOT from live verification, which tested Codex discovery/settings (X3/X5) not the TOML field schema. Slice #3 must confirm `developer_instructions` and the key names against the installed `codex` build before coding, since a wrong key ships silently-malformed output no diff-against-self AC would catch.)*
4. **Gemini** output (local): markdown into the workspace `.gemini/agents/*.md` with frontmatter **reduced to the recognized-key subset only** — `name` (slug `^[a-z0-9-_]+$`), required non-empty `description`, and any present-and-valid `kind`/`tools[]`/`model`/`temperature`/`max_turns`/`timeout_mins`/`display_name`/`mcp_servers`. Body = system prompt. Every unrecognized key stripped (Gemini rejects the whole agent otherwise, G1). *(Corrects story #31's "reduced to name and description" — the subset is larger and schema-exact.)*
5. Effort is validated **per target** (each adapter independently) against that tool's accepted set:
   - **Claude** accepts named `{low, medium, high, xhigh, max}` **or any integer literal** (verdict C3; `int` is not a sixth literal — it denotes "an integer is also accepted"). Rule: valid iff one of the five named strings or parses as an integer. *(If the `int` interpretation proves wrong at implementation, fall back to the five named strings only — stricter, never looser.)*
   - **Codex** effort = `codex-effort` if present, else `effort`; validated against `{none, minimal, low, medium, high, xhigh}`.
   - **Resolution policy (divergent values):** validation is per-target and writes are per-target. A value valid for a target is written to that target; a value out-of-set for a target **fails that target only** with a clear error naming the subagent, the target, and the value (e.g. `effort 'max' invalid for Codex — set codex-effort`), writes nothing for that target, and makes the overall run exit non-zero — while **other targets still sync**. So canonical `effort: max` with no `codex-effort` updates Claude and errors the Codex target; it never silently drops the value nor blocks unrelated targets. This is why validation happens before write: Codex would otherwise accept a bad value locally and fail only at API-call time.

### O2 — Adapter realignment

6. Extend `AgentAdapter` with subagent path + per-tool transform functions, nullable/target-scoped per tool: Claude + Gemini subagent targets are **workspace-local**; the Codex subagent target is **global** (`~/.codex/agents/`) with local marked inert.
7. Correct the drifted premises in adapter code/config: Gemini subagent transform is the strict reduced schema (not name+description-only); Gemini and Claude `@import` both resolve, so their instruction loading strategy **may** switch inline→reference where it removes duplication (Codex stays composed/inline).
8. The per-tool effort/reasoning enums live as named constants at the FR5 validator (single source of truth for the accepted sets) — verified via AC4b, which exercises them.

### O3 — Guardrails

9. Warn when any single composed Codex `AGENTS.md` file (global or nested) reaches **≥ 90 % of the 32768 B budget (≥ 29491 B)** — Codex truncates it **per file, silently** (X2), so the warning fires with headroom before loss, not only after.
10. Warn when a Codex `AGENTS.override.md` exists at the Codex home — it **fully replaces** the symlinked `AGENTS.md` agup manages (X1), silently defeating the sync.

### O4 — Settings parity (global-only)

11. Manage Gemini **global** `~/.gemini/settings.json`: deep-merge canonical into existing, **retain unknown keys**, emit **2-space** indent + trailing newline (matches Gemini's own normalization).
12. Manage Codex **global** `~/.codex/config.toml` with a single merge contract: **surgical, format-preserving, patch-wins.** Managed keys are updated in place to the canonical value; new managed keys are added; comments, key order, and unmanaged/unknown keys are left byte-identical. Never a lossy full re-serialize. Implemented with a **zero-runtime-dependency** TOML editor (Bun + stdlib only). *(Matches Codex's own surgical-edit behavior, X5, and mirrors `deepMergeJson`'s patch-wins scalar-overwrite semantics.)*
13. Codex + Gemini `settingsSource`/`settingsTarget` adapter fields become non-null; both flow through the same materialize-not-symlink path as Claude settings. **Settings are global-only — no project-scoped settings target.**

### O5 — Local delivery model

14. `agup sync --local` delivers rules to the native **project workspace** carrier of **all three** tools: Claude `.claude/rules/`, Codex `AGENTS.md`, Gemini `GEMINI.md` — under the uniform project-scoped contract (sentinel-gated, git-excluded, idempotent).
15. `agup sync --local` delivers subagents to the workspace of **two** tools — Claude `.claude/agents/`, Gemini `.gemini/agents/` — under the same project-scoped contract. **Codex local subagents are omitted** (tool-inert, X3): the `--local` run writes no Codex subagent file and **reports** (O7) that Codex subagents are delivered by the global `agup sync` run (which writes `~/.codex/agents/`, FR1/FR3) — never a silent skip.
16. The **`--agent` selector** chooses which agents to scaffold for a `--local` run; a **capability gate** auto-skips any surface a selected agent does not support (e.g. Codex local subagents) and feeds the skip into the disclaimer output (O7). Default (no `--agent`) = all supported agents.

### O6 — Stale-knowledge cleanup

17. Retire stale premises in the **repo** (code comments + docs, grep-verifiable): "only Claude has JSON settings", path-scoping "broken" (→ "absent"; the local justification is now **subagent read-scope**, not path-scoping), Gemini "name+description only". Each retirement cites the live verdict. The wrong external-vault note `26-04-17-...` (`bypassPermissions` claim) lives in the operator's Obsidian vault (out-of-repo) — its correction is a manual follow-up, tracked but not gated by an AC.

### O7 — Disclaimer output

18. After a sync run, agup emits a **per-agent disclaimer** listing every surface **that run processes** which is unsupported, inert, or routed to the other scope for that agent — at minimum, on a `--local` run, the Codex-local-subagent inert → delivered-by-global-run notice (D9). Scoped to surfaces the run actually touches (a pure global `agup sync` has no local-subagent surface to disclaim). Visible in normal and `--dry-run` output; a surface a run processes is **never silently skipped**.

### D8 — Vocabulary

19. Adopt **"subagent"** as the canonical term for the synced spawn-able artifact; create `base/subagents/` as its canonical dir; record ADR 0003 and add a CONTEXT.md glossary entry distinguishing it from "agent" (target CLI).

## Non-Functional Requirements

- **Native-format fidelity:** each tool's output parses and loads in that tool without manual fixups (Claude md, Codex TOML, Gemini reduced md).
- **Idempotency:** unchanged canonical source → zero target writes (`writeFileIfChanged`), on every surface including local subagents/rules and the global settings targets.
- **Zero runtime dependencies:** the Codex TOML editor uses only Bun + stdlib; surgical and format-preserving (patch-wins on managed keys, never a lossy full re-serialize).
- **No silent content loss or silent skip:** every known tool-side silent-defeat condition emits a warning, and every unsupported/inert/rerouted surface emits a disclaimer, visible in normal and `--dry-run` output.
- **Manifest discipline:** every managed target is recorded in `managed-files.json`; foreign files (no matching canonical source) are never touched.
- **Gate:** `bun run check` passes (format, lint incl. no-`as`, typecheck, tests).

## Acceptance Criteria

1. **Zero hand-maintained files, adoption included:** starting from a target dir that already contains a pre-existing hand-materialized file at a managed name (the v0.2 baseline) plus one foreign file, sync overwrites the managed file to generated native content, leaves the foreign file byte-identical, and lists only managed targets in `managed-files.json`; no canonical surface requires a manual per-tool edit. *(Verify: seed canonical source + a stale managed file + a foreign file, sync, diff each against expected; assert foreign file unchanged and managed file adopted.)*
2. **One edit propagates (two commands):** editing a single `base/subagents/*.md` then running **both** `agup sync --local` (updates Claude+Gemini workspace agent files) and `agup sync` (updates the Codex global agent file) reflects the edit in every deliverable tool agent file; an immediate second run of each command reports `changed: 0`. *(Verify: test asserts changed counts across two runs of each command, and that neither command writes the other scope's subagents.)*
3. **Guardrails fire:** with an `AGENTS.override.md` present, sync emits an override-shadow warning; with a Codex `AGENTS.md` composed to ≥ 29491 B (≥ 90 % of budget), it emits a byte-budget warning; below the threshold it does not. *(Verify: construct each fixture, assert warning present at/above threshold and absent below.)*
4. **Gemini strictness honored:** a canonical subagent carrying Claude/Codex-only keys (`effort`, `codex-model`, `color`, …) produces a Gemini `.md` whose frontmatter contains only recognized keys. *(Verify: transform-level test asserts emitted key set ⊆ Gemini allowlist.)*
   4b. **Effort validated per target (FR5):** three cases. (i) **Divergent value, no override:** canonical `effort: max`, no `codex-effort` → Claude subagent written with `max`, Codex target errors (clear message), run exits non-zero, no Codex file written, no silent drop. (ii) **Divergent value, override present:** canonical `effort: max` + `codex-effort: high` → Claude written with `max`, Codex written with `model_reasoning_effort = high`, run succeeds. (iii) **Universally invalid value** (e.g. `effort: extreme`, no override) → every target using it errors and writes nothing. *(Verify: assert per-target write/error outcomes and exit code for each case.)*
5. **Settings co-managed safely + edits propagate (global):** merging into a global Gemini `settings.json` and a global Codex `config.toml` that each carry (a) a pre-existing unknown key and (b) a managed key at a stale value — retains the unknown key and (Codex) its comments/order, **and** overwrites the managed key to the canonical value. *(Verify: round-trip test on each format asserting both the retained foreign key and the updated managed value.)*
6. **Local delivery reaches every workspace carrier + reroutes Codex subagents:** `agup sync --local` writes rules into all three project carriers (Claude `.claude/rules/`, Codex `AGENTS.md`, Gemini `GEMINI.md`) sentinel-gated and git-excluded, and subagents into the workspace of Claude `.claude/agents/` + Gemini `.gemini/agents/`; the Codex-local-subagent omission-and-reroute-to-global is reported in output, not silent. A second run reports `changed: 0`. *(Verify: test asserts each carrier's content, the git-exclude entry, the reported Codex reroute, and idempotency.)*
   6b. **Selector + capability gate (FR16):** `agup sync --local --agent gemini` scaffolds only Gemini's supported local surfaces; a run selecting Codex reports the local-subagent skip via the disclaimer. *(Verify: assert per-agent surface set written and the disclaimer content.)*
7. **Disclaimer output (O7/FR18):** a `--local` run (normal and `--dry-run`) emits a per-agent disclaimer naming at least the Codex-local-subagent inert → delivered-by-global-run reroute; no surface a run processes is silently skipped. *(Verify: assert disclaimer text present in both output modes of the `--local` run.)*
8. **Cleanup + vocabulary landed:** grep for each retired stale string (FR17 repo list — code + docs, incl. path-scoping "broken") returns 0 hits; `docs/adr/0003-*.md` exists and CONTEXT.md has the subagent glossary entry (FR19). *(Verify: grep + path existence checks. Out-of-repo vault note excluded — see FR17.)*
9. **Gate green:** `bun run check` passes.

## Risks & Mitigations

- **Codex `AGENTS.override.md` full-replace (shipped-code risk).** Likelihood: medium · Impact: high. Mitigation: FR10 warning; document `CODEX_HOME` relocation in the same check.
- **Codex 32 KiB silent truncation.** Likelihood: medium · Impact: medium. Mitigation: FR9 per-file byte-budget warning; keep global `AGENTS.md` small.
- **Gemini whole-agent rejection on one bad key.** Likelihood: high without stripping · Impact: high. Mitigation: FR4 emit-only-recognized-keys transform + AC4 key-set test.
- **Local subagent discovery unverified for Claude/Gemini.** Likelihood: medium · Impact: high (FR15 ships inert files — the silent-no-op class O3/O7 exists to prevent). Verification confirmed only the Codex *negative* (X3, project `.codex/agents/` inert); it did **not** confirm Claude `.claude/agents/` or Gemini `.gemini/agents/` actually load workspace-scope agents. Mitigation: probe both (headless spawn of a project-scoped agent) as the first task of slice #8; if either doesn't discover, drop it from FR15 and disclaim like Codex.
- **Codex TOML editor is a hidden lift / corrupts config.** Likelihood: medium · Impact: high. Note: the D4 "flag cleared" verdict is about Codex *tolerating* merges, not editor feasibility — do not under-scope slice #7. Mitigation: prefer a minimal line-oriented surgical editor that rewrites only managed keys' lines; round-trip test on a comment-laden fixture (AC5); never a lossy full re-serialize.
- **Local delivery propagation cost.** Likelihood: certain · Impact: low (accepted trade-off). A universal rule now delivers per-project, so propagating a change = re-run `agup sync --local` per project. Mitigation: canonical source stays single (`$AGENTS_HOME`); agup automates the copy. Accepted because it buys subagents actually reading rules on all three agents and dissolves the v0.4 sandbox read-scope problem.
- **Vocabulary collision leaks into story wording.** Likelihood: medium · Impact: low-medium. Mitigation: settle "subagent" + `base/subagents/` before stories fan out (D8/FR19); amend story #31.
- **Gemini e2e unverifiable locally.** Likelihood: high · Impact: low (test coverage gap only). Mitigation: assert on startup-phase/transform behavior; defer model-turn e2e to API-key/Vertex auth.

## Vertical Slice Hints

Each maps to an objective and is independently demoable. Suggested order:

1. **Vocabulary + canonical dir (D8/FR19):** `base/subagents/`, ADR 0003, CONTEXT.md entry, amend story #31 wording. Unblocks all subagent slices. *(Small; do first.)*
2. **Subagent transform + delivery — Claude local (FR1-2, FR6):** extend `AgentAdapter` with subagent fns; Claude = verbatim materialize into workspace `.claude/agents/`; manifest + idempotency + dry-run. Demo: edit → `sync --local` → workspace Claude agent dir updated.
3. **Subagent sync — Codex TOML global (FR3, FR5-effort):** md→TOML transform, effort/model mapping, enum validation; target global `~/.codex/agents/` (local inert). Demo: same canonical file → valid `.toml`.
4. **Subagent sync — Gemini strict local (FR4, AC4):** md→reduced-md transform, key-stripping; target workspace `.gemini/agents/`. Demo: agent with foreign keys → Gemini-valid `.md`.
5. **Guardrails (O3/FR9-10):** override-shadow + byte-budget warnings.
6. **Settings parity — Gemini global (O4/FR11,13):** deep-merge `~/.gemini/settings.json`, 2-space.
7. **Settings parity — Codex global (O4/FR12,13):** zero-dep surgical patch-wins TOML merge. Substantial slice (hand-rolled format-preserving editor) — scope accordingly.
8. **Local delivery model (O5/FR14-16):** first probe Claude/Gemini workspace-agent discovery (see Risks); then rules ×3 carriers, subagents ×2, the `--agent` selector + capability gate.
9. **Disclaimer output (O7/FR18):** per-agent unsupported/inert/reroute reporting, wired into both output modes.
10. **Instruction reference switch (O2/FR7, optional):** Gemini/Claude inline→reference.
11. **Stale-knowledge cleanup (O6/FR17):** comments, docs, vault.

## Dependencies

- **Verification complete** (021eb422b5fd) + **read-scope research** (1836e78bf8a3) — all blocking unknowns closed; no further probes gate this PRD except the local-subagent-discovery probe folded into slice #8.
- **D8 vocabulary decision** must land (ADR 0003) before subagent slices, since it names the canonical dir.
- **Story #31 amendment** — its Gemini AC ("reduced to name and description") is stale vs FR4; its Codex effort handling predates the `codex-effort` per-tool override and per-target validation policy (FR5); its delivery premise predates local-first (subagents are local, not global). Correct all three before it drives implementation.
- Verify sandbox `../agup-verify/` teardown is user-pending (housekeeping, non-blocking).

## Feedback Loops

- `bun run check` — the single gate (format:check, lint, typecheck, test). Must pass before any commit.
- `bun test tests/` — targeted during TDD slices.
- `bun build src/cli.ts --compile --outfile bin/agup` then run against a temp `$AGENTS_HOME` + temp project — end-to-end smoke of a real global + `--local` sync.

## Open Questions / Gaps

- **Gemini local build-now (chosen)** — v0.3 builds Gemini workspace subagent delivery; residual risk is the unverified discovery probe (slice #8).
- **Codex 32 KiB: warn-only (chosen for v0.3) vs auto-split** into nested scope — auto-split deferred; revisit if warnings fire often.
- **AGENTS.md as canonical base filename** — all three tools now converge on `AGENTS.md`, but `CONTEXT.md:24` forbids it at source (reserved for Codex output). Adopt or keep forbidden? Not needed for v0.3.
- **Instruction reference switch (FR7)** is optional — decide per-adapter whether inline→reference is worth it given Codex must stay composed.
- **Global main structure file also deliverable local?** For the v0.4 sandbox it may be simpler to inject as a project file — decide in v0.4, not v0.3.
- **Deferred low-stakes probes** (do not block): Claude subagent body→system-prompt injection (C4, auth-blocked); max `@import` nesting depth (C5); Gemini model-turn e2e (dead free-tier — needs API-key/Vertex); user-scope `~/.claude/rules/` auto-load (dir absent); Codex subagent→skill misroute #18823 (not reproduced ≠ fixed).

## Sources

- `plans/v0.3/direction-v0.3.md` — settled local-first delivery model, layering, read-scope evidence.
- `plans/v0.3/7ef660000717-prd-v0-3-direction.md` — original direction snapshot, decisions D1–D8.
- `plans/v0.3/021eb422b5fd-verification-report.md` — live verification verdicts (Claude 2.1.202 / codex 0.142.5 / Gemini 0.46.0).
- `plans/v0.3/1836e78bf8a3-research-subagent-read-scope.md` + `1836e78bf8a3-research-agent-loading-scopes.md` — per-agent global-read + discovery scopes (X3 Codex inert).
- `plans/v0.3/4a0a9caf1c79-research-agup-v0-3-realign.md` + `4a0a9caf1c79-research-addendum-restored.md` — 2026-07 realign research.
- `plans/stories/story-agup-agents-sync.md` (GH #31) — subagent sync story (Gemini/Codex/global premises to amend).
- Codebase map: `src/lib/adapter.ts`, `src/lib/sync.ts`, `src/lib/sync-local.ts`, `src/lib/fs.ts`, `src/commands/sync.ts`, `CONTEXT.md`, `docs/adr/0001`, `docs/adr/0002`.
</content>
</invoke>
