---
date: 26-07-07
source-artifacts:
  - discover-brief: none
  - research: 4a0a9caf1c79-research-agup-v0-3-realign.md (+ 4a0a9caf1c79-research-addendum-restored.md)
  - spike: none
  - direction: 7ef660000717-prd-v0-3-direction.md
  - verification: 021eb422b5fd-verification-report.md
  - story: ../stories/story-agup-agents-sync.md (GH #31)
status: reviewed
next: write-epic
confidence: high
reviewer-iterations: 4
---

# PRD: agup v0.3 — full agent-surface parity

## Goal

Make `agup` sync one canonical source into every covered configuration surface of all three targeted CLIs — Claude Code, Codex, Gemini — so that editing one file updates every agent, globally and per-project, in each tool's native format, with no hand-maintained tool-config file left behind. v0.3 adds the headline missing surface (**subagents**) and realigns the shipped v0.2 adapter premises to observed 2026-07 tool behavior. Audience is K1's personal infra: the repo is public but optimizes for one operator's workflow, so pragmatic cuts are allowed.

## Success Metrics

| Metric | Baseline (v0.2) | Target (v0.3) | How measured |
|---|---|---|---|
| Hand-maintained tool-config files across covered surfaces (instructions, rules, settings, subagents) × 3 agents | subagents hand-materialized in every tool dir; settings hand-kept for Codex+Gemini | **0** | After the first v0.3 sync **adopts** (overwrites) the hand-materialized files at managed names, every covered file in a tool dir is either agup-managed (in `managed-files.json`) or explicitly foreign-and-untouched. No canonical surface requires manual per-tool edits. |
| Edits to propagate one subagent change to all tools | N (one manual edit per tool) | **1** canonical edit | Edit one `base/subagents/*.md`, run `agup sync`, all tool agent files reflect the change in native format. |
| Idempotent re-run writes | n/a | **0** writes on unchanged source | `agup sync` twice → second run reports `changed: 0`. |
| Silent content-loss conditions that warn | 0 (override-shadow + byte-budget silent) | **all known** (≥2: Codex override-shadow, per-file 32 KiB) | Construct each condition; assert `agup sync` emits a warning action. |
| Research unknowns closed by observed behavior before ship | — | **100%** | Every decision cites a verification verdict (021eb422b5fd) or an explicit deferred/low-stakes residual. |

## Problem Statement

Three drivers, all now evidence-backed (verification report 021eb422b5fd, CLIs Claude 2.1.202 / codex 0.142.5 / Gemini 0.46.0):

1. **Subagents are unmanaged.** Tool agent dirs hold static hand-materialized copies with no regeneration path. `agup sync` covers instructions, rules, and settings but not subagents (`grep -rni subagent src/` → 0 hits). Editing a subagent means hand-editing every tool's dir in every tool's format.
2. **Shipped v0.2 adapter premises drifted.** Research found: the Gemini subagent premise was wrong (Gemini reads md+YAML with a **strict** Zod schema, not "name+description only"); Codex silently truncates any single AGENTS.md file past 32768 B; Gemini now resolves `@import` (the "inline only" premise is stale); Codex `config.toml` and Gemini `settings.json` both exist and are safe to co-manage (the "only Claude has JSON settings" premise is dead); `sync --local` was founded on a "Claude path-scoping is broken" premise that is actually "path-scoping is **absent** on every tool" — a different, still-valid justification.
3. **Sync can silently lose content.** A Codex `~/.codex/AGENTS.override.md` **fully replaces** (not merges) the symlinked `AGENTS.md`; the 32 KiB per-file budget truncates **silently**. Both defeat a successful-looking sync with zero operator signal.

## Approach

Keep the existing **compose → cache → symlink-per-adapter** pipeline. The pipeline is the product: it automates the heavy lifting, and it is required regardless because Codex resolves no `@import`s, so a composed/inlined variant must exist for at least one tool. Extend, don't replace:

- **Extend the `AgentAdapter` seam** (`src/lib/adapter.ts`) with subagent path + transform functions per surface, nullable where the tool does not support the surface (Codex project subagents are inert → null).
- **Model subagent and new-settings output on the existing "materialize, not symlink" precedent** — Claude settings deep-merge (`sync.ts:122-138`) is the template: write-in-place, manifest-tracked, idempotent via `writeFileIfChanged`.
- **Per-adapter key-stripping is mandatory, not cosmetic** — Gemini rejects a whole agent on one unknown key, so the canonical→Gemini transform emits only recognized keys.
- **Guardrails are a feature** — sync warns whenever a tool-side mechanism would silently defeat it.

**Rejected: shared-AGENTS.md + shims.** Codex resolves no imports (needs a composed variant anyway), and Claude has no native AGENTS.md support (issue #6235 open), so a shim architecture is asymmetric and buys nothing over the existing per-adapter compose.

## Design Decisions

Locked in the direction snapshot (D1–D8), each now carrying its verification verdict.

| # | Decision | Verdict / rationale |
|---|---|---|
| D1 | Goal = full agent-surface parity (instructions, rules, settings, subagents), realigned to 2026-07 reality | Agents sync is the headline; realignment is the foundation. |
| D2 | Audience = K1 personal infra; pragmatic cuts allowed | Repo public, optimizes for own workflow. |
| D3 | Keep compose→cache→symlink per adapter; shared-AGENTS.md + shims **rejected** | Reaffirmed: Codex resolves no imports (append-only settings + no-import both confirm), Claude no native AGENTS.md. |
| D4 | Settings full parity — manage Gemini `settings.json` + Codex `config.toml` like Claude's | **CONFIRMED, flag cleared.** Codex does format-preserving surgical TOML edits + tolerates unknown keys (X5); Gemini deep-merges via `comment-json`, retains unknown keys (G4). Residual is implementation-only: TOML editor must be format-preserving/append-only; emit Gemini 2-space. |
| D5 | Memory surface (`~/.claude/agent-memory/`) deferred, watched | Runtime state, not materialized config. |
| D6 | `sync --local` re-founded as a uniform project-scoped contract; local scope = rules ×3 + subagents ×**2** | **JUSTIFIED, premise reframed.** No tool has user-level path-scoping (H2 refuted for glob-scoping) → project-specific delivery still needed. Carriers: Claude `.claude/rules/` (auto-loads, proven live C1), Codex `AGENTS.md`, Gemini `GEMINI.md`. Codex project subagents **inert** (X3) → dropped from local scope. |
| D7 | Guardrails are a feature: warn when a tool-side mechanism silently defeats sync | **CONFIRMED with teeth.** (X1) `AGENTS.override.md` fully replaces symlinked `AGENTS.md`; (X2) `project_doc_max_bytes` = 32768 B **per-file**, truncation silent. |
| D8 | Vocabulary: adopt **"subagent"** for the synced artifact; canonical dir = **`base/subagents/`** | ADR 0002 already fixes "agent" = target CLI, so the spawn-able artifact needs its own term. `base/agents/` would collide. Needs ADR 0003 + CONTEXT.md glossary entry. |

### Verified tool behavior feeding these decisions

- **Subagent frontmatter strictness** (the sharpest divergence): Claude ignores unknown keys and loads (C2); Codex tolerates unknown keys silently (X5); **Gemini rejects the whole agent** on any unknown key / wrong type / missing `description` — Zod `.strict()` (G1). Authoritative Gemini schema (G5): `name` slug `^[a-z0-9-_]+$`, `description` required non-empty, `kind` optional literal `local|remote`, `tools[]` ⊂ builtin/MCP allowlist, `model`/`temperature`/`max_turns`/`timeout_mins`/`display_name`/`mcp_servers` optional. Exact field is `timeout_mins`.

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
- **Settings targets are managed, not foreign.** A pre-existing user `settings.json`/`config.toml` is a managed target: agup merges into it (patch-wins on managed keys) and records it in the manifest. "Never touched" applies only to files with no canonical counterpart — it is not a promise to leave a managed file byte-identical.
- Every managed write is recorded in `managed-files.json`.

## Non-Goals / Out of Scope

- Shared-AGENTS.md architecture / shims (D3, rejected).
- Skills, hooks, commands, workflows, MCP, memory sync — cross-agent now, still deferred (incl. `~/.claude/agent-memory/`, D5).
- Cursor / opencode adapters (follow-up story).
- `settings-local` scope.
- Subagent **content** changes — the role agents' bodies are inputs, not part of this work.
- Codex **project** subagents — tool-inert (X3), not deliverable.
- Codex 32 KiB auto-split — v0.3 is warn-only (see Open Questions).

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

Grouped by objective (O1–O6 from the direction snapshot).

### O1 — Subagent sync, global

1. `agup sync` materializes every `base/subagents/*.md` into each supported tool's agent dir in native format, following the ownership contract (above): managed targets — including any v0.2 hand-materialized file at a managed name — are created/overwritten (adopted); foreign files (no matching canonical source) are untouched; manifest-tracked, idempotent, dry-run visible.
2. **Claude** output: the markdown copied unchanged (after the FR5 effort gate) into `~/.claude/agents/` (unknown frontmatter keys tolerated, C2).
3. **Codex** output: TOML into `~/.codex/agents/*.toml` with `name`, `description`, `developer_instructions` (the markdown body), `(codex-effort ?? effort)`→`model_reasoning_effort`, `(codex-model ?? model)`→`model`. *(Field names sourced from the realign research — Codex subagents docs, marked "still valid, no work" — NOT from live verification, which tested Codex discovery/settings (X3/X5) not the TOML field schema. Slice #3 must confirm `developer_instructions` and the key names against the installed `codex` build before coding, since a wrong key ships silently-malformed output no diff-against-self AC would catch.)*
4. **Gemini** output: markdown into `~/.gemini/agents/*.md` with frontmatter **reduced to the recognized-key subset only** — `name` (slug `^[a-z0-9-_]+$`), required non-empty `description`, and any present-and-valid `kind`/`tools[]`/`model`/`temperature`/`max_turns`/`timeout_mins`/`display_name`/`mcp_servers`. Body = system prompt. Every unrecognized key stripped (Gemini rejects the whole agent otherwise, G1). *(Corrects story #31's "reduced to name and description" — the subset is larger and schema-exact.)*
5. Effort is validated **per target** (each adapter independently, matching the existing per-adapter sync isolation) against that tool's accepted set:
   - **Claude** accepts named `{low, medium, high, xhigh, max}` **or any integer literal** (verdict C3 recorded the set as `{low,medium,high,xhigh,max,int}`; `int` is not a sixth literal string — it denotes "an integer is also accepted"). Rule: valid iff one of the five named strings or parses as an integer. *(If the `int` interpretation proves wrong at implementation, fall back to the five named strings only — stricter, never looser.)*
   - **Codex** effort = `codex-effort` if present, else `effort`; validated against `{none, minimal, low, medium, high, xhigh}`.
   - **Resolution policy (divergent values):** validation is per-target and writes are per-target (as the engine already isolates adapters). A value valid for a target is written to that target; a value out-of-set for a target **fails that target only** with a clear error naming the subagent, the target, and the value (e.g. `effort 'max' invalid for Codex — set codex-effort`), writes nothing for that target, and makes the overall run exit non-zero — while **other targets still sync**. So canonical `effort: max` with no `codex-effort` updates Claude and errors the Codex target; it never silently drops the value nor blocks unrelated targets. This is why validation happens before write: Codex would otherwise accept a bad value locally and fail only at API-call time.

### O2 — Adapter realignment

6. Extend `AgentAdapter` with subagent path + per-tool transform functions, nullable where unsupported (Codex **project** subagents → null).
7. Correct the drifted premises in adapter code/config: Gemini subagent transform is the strict reduced schema (not name+description-only); Gemini and Claude `@import` both resolve, so their instruction loading strategy **may** switch inline→reference where it removes duplication (Codex stays composed/inline).
8. The per-tool effort/reasoning enums live as named constants at the FR5 validator (single source of truth for the accepted sets) — verified via AC4b, which exercises them.

### O3 — Guardrails

9. Warn when any single composed Codex `AGENTS.md` file (global or nested) reaches **≥ 90 % of the 32768 B budget (≥ 29491 B)** — Codex truncates it **per file, silently** (X2), so the warning fires with headroom before loss, not only after.
10. Warn when a Codex `AGENTS.override.md` exists at the Codex home — it **fully replaces** the symlinked `AGENTS.md` agup manages (X1), silently defeating the sync.

### O4 — Settings parity

11. Manage Gemini `settings.json`: deep-merge canonical into existing, **retain unknown keys**, emit **2-space** indent + trailing newline (matches Gemini's own normalization).
12. Manage Codex `config.toml` with a single merge contract: **surgical, format-preserving, patch-wins.** Managed keys are updated in place to the canonical value (an existing managed key's value is overwritten, not left stale — this is what makes "one edit propagates" hold for Codex); new managed keys are added; comments, key order, and unmanaged/unknown keys are left byte-identical. Never a lossy full re-serialize. Implemented with a **zero-runtime-dependency** TOML editor (Bun + stdlib only). *(This matches Codex's own surgical-edit behavior, X5, and mirrors `deepMergeJson`'s patch-wins scalar-overwrite semantics for the JSON surfaces.)*
13. Codex + Gemini `settingsSource`/`settingsTarget` adapter fields become non-null; both flow through the same materialize-not-symlink path as Claude settings.

### O5 — Local sync re-founding

14. `agup sync --local` delivers rules to the native project carrier of **all three** tools: Claude `.claude/rules/`, Codex `AGENTS.md`, Gemini `GEMINI.md` — under the uniform project-scoped contract (sentinel-gated, git-excluded, idempotent).
15. `agup sync --local` delivers subagents to **two** tools only — Claude `.claude/agents/`, Gemini `.gemini/agents/`. **Codex project subagents are omitted** (tool-inert, X3), and the omission is stated (not silent).

### O6 — Stale-knowledge cleanup

16. Retire stale premises in the **repo** (code comments + docs, grep-verifiable): "only Claude has JSON settings", path-scoping "broken" (→ "absent"), Gemini "name+description only". Each retirement cites the live verdict. The wrong external-vault note `26-04-17-...` (`bypassPermissions` claim) lives in the operator's Obsidian vault (out-of-repo) — its correction is a manual follow-up, tracked but not gated by an AC.

### D8 — Vocabulary

17. Adopt **"subagent"** as the canonical term for the synced spawn-able artifact; create `base/subagents/` as its canonical dir; record ADR 0003 and add a CONTEXT.md glossary entry distinguishing it from "agent" (target CLI).

## Non-Functional Requirements

- **Native-format fidelity:** each tool's output parses and loads in that tool without manual fixups (Claude md, Codex TOML, Gemini reduced md).
- **Idempotency:** unchanged canonical source → zero target writes (`writeFileIfChanged`), on every surface including subagents and the new settings targets.
- **Zero runtime dependencies:** the Codex TOML editor uses only Bun + stdlib; it is surgical and format-preserving (patch-wins on managed keys, never a lossy full re-serialize).
- **No silent content loss:** every known tool-side silent-defeat condition emits a warning action visible in normal and `--dry-run` output.
- **Manifest discipline:** every managed target is recorded in `managed-files.json`; foreign files (no matching canonical source, per the ownership contract) are never touched.
- **Gate:** `bun run check` passes (format, lint incl. no-`as`, typecheck, tests).

## Acceptance Criteria

1. **Zero hand-maintained files, adoption included:** starting from a tool dir that already contains a pre-existing hand-materialized file at a managed name (the v0.2 baseline) plus one foreign file, `agup sync` overwrites the managed file to generated native content, leaves the foreign file byte-identical, and lists only managed targets in `managed-files.json`; no canonical surface requires a manual per-tool edit. *(Verify: seed canonical source + a stale managed file + a foreign file, sync, diff each against expected; assert foreign file unchanged and managed file adopted.)*
2. **One edit propagates:** editing a single `base/subagents/*.md` and re-running `agup sync` updates all supported tool agent files; an immediate second run reports `changed: 0`. *(Verify: test asserts changed counts across two runs.)*
3. **Guardrails fire:** with an `AGENTS.override.md` present, `agup sync` emits an override-shadow warning; with a Codex `AGENTS.md` composed to ≥ 29491 B (≥ 90 % of budget), it emits a byte-budget warning; below the threshold it does not. *(Verify: construct each fixture, assert warning present at/above threshold and absent below.)*
4. **Gemini strictness honored:** a canonical subagent carrying Claude/Codex-only keys (`effort`, `codex-model`, `color`, …) produces a Gemini `.md` whose frontmatter contains only recognized keys. *(Verify: transform-level test asserts emitted key set ⊆ Gemini allowlist.)*
   4b. **Effort validated per target (FR5):** three cases. (i) **Divergent value, no override:** canonical `effort: max`, no `codex-effort` → Claude subagent written with `max`, Codex target errors (clear message), run exits non-zero, no Codex file written, no silent drop. (ii) **Divergent value, override present:** canonical `effort: max` + `codex-effort: high` → Claude written with `max`, Codex written with `model_reasoning_effort = high`, run succeeds (pins the escape hatch). (iii) **Universally invalid value** (e.g. `effort: extreme`, no override) → every target using it errors and writes nothing. *(Verify: assert per-target write/error outcomes and exit code for each case.)*
5. **Settings co-managed safely + edits propagate:** merging into a Gemini `settings.json` and a Codex `config.toml` that each carry (a) a pre-existing unknown key and (b) a managed key at a stale value — retains the unknown key and (Codex) its comments/order, **and** overwrites the managed key to the canonical value. *(Verify: round-trip test on each format asserting both the retained foreign key and the updated managed value.)*
6. **Local sync delivers to every project carrier:** `agup sync --local` writes rules into all three project carriers (Claude `.claude/rules/`, Codex `AGENTS.md`, Gemini `GEMINI.md`) sentinel-gated and git-excluded, and subagents into Claude `.claude/agents/` + Gemini `.gemini/agents/`; the Codex-subagent omission is reported in output, not silent. A second run reports `changed: 0`. *(Verify: test asserts each carrier's content, the git-exclude entry, the reported omission, and idempotency.)*
7. **Cleanup + vocabulary landed:** grep for each retired stale string (FR16 repo list — code + docs) returns 0 hits; `docs/adr/0003-*.md` exists and CONTEXT.md has the subagent glossary entry (FR17). *(Verify: grep + path existence checks. Out-of-repo vault note is excluded — see FR16.)*
8. **Gate green:** `bun run check` passes.

## Risks & Mitigations

- **Codex `AGENTS.override.md` full-replace (shipped-code risk).** Likelihood: medium · Impact: high (sync silently no-ops for Codex instructions). Mitigation: FR10 warning; document `CODEX_HOME` relocation in the same check.
- **Codex 32 KiB silent truncation.** Likelihood: medium · Impact: medium (rules silently dropped). Mitigation: FR9 per-file byte-budget warning; keep global `AGENTS.md` small; nested-scope emission as a later option.
- **Gemini whole-agent rejection on one bad key.** Likelihood: high without stripping · Impact: high (agent silently absent). Mitigation: FR4 emit-only-recognized-keys transform + FR-AC4 key-set test.
- **Project-scope subagent discovery unverified for Claude/Gemini.** Likelihood: medium · Impact: high (FR15 ships inert files — the silent-no-op class O3 exists to prevent). Verification confirmed only the Codex *negative* (X3, project `.codex/agents/` inert); it did **not** confirm Claude `.claude/agents/` or Gemini `.gemini/agents/` actually load project-scope agents. Mitigation: probe both (headless spawn of a project-scoped agent) as the first task of slice #8; if either doesn't discover, drop it from FR15 like Codex.
- **Codex TOML editor is a hidden lift / corrupts config.** Likelihood: medium · Impact: high (a hand-rolled comment/order-preserving TOML editor is substantial, and corruption breaks the user's Codex). Note: the D4 "flag cleared" verdict is about Codex *tolerating* merges, not about editor feasibility — do not under-scope slice #7. Mitigation: prefer a minimal line-oriented surgical editor that rewrites only managed keys' lines (not a full parse→serialize); round-trip test on a comment-laden fixture (AC5); never a lossy full re-serialize.
- **Vocabulary collision leaks into story wording.** Likelihood: medium · Impact: low-medium (rework). Mitigation: settle "subagent" + `base/subagents/` before stories fan out (D8/FR17); amend story #31.
- **Gemini e2e unverifiable locally.** Likelihood: high · Impact: low (test coverage gap only). Mitigation: assert on startup-phase/transform behavior; defer model-turn e2e to API-key/Vertex auth (see Open Questions).

## Vertical Slice Hints

Each maps to an objective and is independently demoable. Suggested order:

1. **Vocabulary + canonical dir (D8/FR17):** `base/subagents/`, ADR 0003, CONTEXT.md entry, amend story #31 wording. Unblocks all subagent slices. *(Small; do first.)*
2. **Subagent sync — Claude (FR1-2, FR6):** extend `AgentAdapter` with subagent fns; Claude = verbatim materialize; manifest + idempotency + dry-run. Demo: edit → sync → Claude agent dir updated.
3. **Subagent sync — Codex TOML (FR3, FR5-effort):** md→TOML transform, effort/model mapping, enum validation. Demo: same canonical file → valid `.toml`.
4. **Subagent sync — Gemini strict (FR4, AC4):** md→reduced-md transform, key-stripping. Demo: agent with foreign keys → Gemini-valid `.md`.
5. **Guardrails (O3/FR9-10):** override-shadow + byte-budget warnings.
6. **Settings parity — Gemini (O4/FR11,13):** deep-merge `settings.json`, 2-space.
7. **Settings parity — Codex (O4/FR12,13):** zero-dep surgical patch-wins TOML merge. Substantial slice (hand-rolled format-preserving editor) — scope accordingly.
8. **Local sync re-founding (O5/FR14-15):** first probe Claude/Gemini project-agent discovery (see Risks); then rules ×3 carriers, subagents ×2.
9. **Instruction reference switch (O2/FR7, optional):** Gemini/Claude inline→reference.
10. **Stale-knowledge cleanup (O6/FR16):** comments, docs, vault.

## Dependencies

- **Verification complete** (021eb422b5fd) — all blocking unknowns closed; no further probes gate this PRD.
- **D8 vocabulary decision** must land (ADR 0003) before subagent slices, since it names the canonical dir.
- **Story #31 amendment** — its Gemini AC ("reduced to name and description") is stale vs FR4; its Codex effort handling predates the `codex-effort` per-tool override and per-target validation policy (FR5); correct both before it drives implementation.
- Verify sandbox `../agup-verify/` teardown is user-pending (housekeeping, non-blocking).

## Feedback Loops

- `bun run check` — the single gate (format:check, lint, typecheck, test). Must pass before any commit.
- `bun test tests/` — targeted during TDD slices.
- `bun build src/cli.ts --compile --outfile bin/agup` then run against a temp `$AGENTS_HOME` — end-to-end smoke of a real sync.

## Open Questions / Gaps

- **Codex 32 KiB: warn-only (chosen for v0.3) vs auto-split** into nested scope — auto-split deferred; revisit if warnings fire often.
- **AGENTS.md as canonical base filename** — all three tools now converge on `AGENTS.md`, but `CONTEXT.md:24` forbids it at source (reserved for Codex output). Adopt or keep forbidden? Not needed for v0.3.
- **Instruction reference switch (FR7)** is optional — decide per-adapter whether inline→reference is worth it given Codex must stay composed.
- **Deferred low-stakes probes** (do not block): Claude subagent body→system-prompt injection (C4, auth-blocked); max `@import` nesting depth (C5); Gemini model-turn e2e (dead free-tier — needs API-key/Vertex); user-scope `~/.claude/rules/` auto-load (dir absent); Codex subagent→skill misroute #18823 (not reproduced ≠ fixed).

## Sources

- `plans/v0.3/7ef660000717-prd-v0-3-direction.md` — direction snapshot, decisions D1–D8, objectives O1–O6.
- `plans/v0.3/021eb422b5fd-verification-report.md` — live verification verdicts (Claude 2.1.202 / codex 0.142.5 / Gemini 0.46.0).
- `plans/v0.3/4a0a9caf1c79-research-agup-v0-3-realign.md` + `4a0a9caf1c79-research-addendum-restored.md` — 2026-07 realign research.
- `plans/stories/story-agup-agents-sync.md` (GH #31) — subagent sync story (Gemini/Codex premises to amend).
- Codebase map: `src/lib/adapter.ts`, `src/lib/sync.ts`, `src/lib/fs.ts`, `src/commands/sync.ts`, `CONTEXT.md`, `docs/adr/0001`, `docs/adr/0002`.
