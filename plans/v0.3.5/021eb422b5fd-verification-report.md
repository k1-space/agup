---
session: 021eb422b5fd
skill: none (executes 7ef660000717-plan-verify-agent-surfaces.md)
timestamp: 2026-07-07
consumes: 7ef660000717-plan-verify-agent-surfaces.md, 7ef660000717-prd-v0-3-direction.md
detail: report-claude.md, report-codex.md, report-gemini.md (in ../../../agup-verify/, teardown-pending)
status: verification complete; 2 probes deferred (auth-blocked), 1 tester verdict corrected by live evidence
---

# Verification report — live-tested agent surfaces (Claude / Codex / Gemini)

CLI versions (verdicts version-pinned): **Claude Code 2.1.202 · codex-cli 0.142.5 · Gemini 0.46.0**.

Method: isolated homes (`CLAUDE_CONFIG_DIR` / `CODEX_HOME` / `HOME`-override), seeded auth, headless probes, backup-first for any real-config touch. Real `~/.claude` `~/.codex` `~/.gemini` never mutated; symlink tripwire matched on all three at teardown.

## Auth reality (shapes what could be probed)
- **Codex** authenticated → X1–X5 ran with real model turns. Fully closed.
- **Claude** keychain OAuth is unreadable by a spawned subprocess (isolated *and* real config both `auth status=none`; no `ANTHROPIC_API_KEY`). Schema/loader questions closed via `--debug` + `stream-json init`; two model-turn probes deferred.
- **Gemini** account-wide `IneligibleTierError` (free-tier client retired) → no model turn runnable. All schema/loader/settings questions closed via startup-phase logs (validation runs pre-auth) + installed-bundle source trace (authoritative).

---

## Cross-tool synthesis (the PRD-relevant deltas)

### 1. Subagent frontmatter strictness — the sharpest divergence
| | unknown key | wrong type / invalid value | missing required |
|---|---|---|---|
| **Claude 2.1.202** | silently ignored, agent loads (C2) | bad `effort` → non-fatal debug note, agent loads (C3) | — |
| **Codex 0.142.5** | tolerated silently (X5) | bad `model_reasoning_effort` NOT locally validated → ships to API, fails at call (X3) | — |
| **Gemini 0.46.0** | **whole agent REJECTED** — Zod `.strict()` (G1) | invalid `tools`/type → **whole agent REJECTED**; `model` unvalidated (G1) | missing `description` → **REJECTED** (G1/G5) |

**Consequence:** a single shared agent `.md` carrying extra keys loads on Claude+Codex but is rejected wholesale by Gemini. The canonical→Gemini adapter **must** emit only recognized keys — strictness makes per-adapter key-stripping mandatory, not cosmetic. Authoritative Gemini schema (G5): `name` slug `^[a-z0-9-_]+$` · `description` required non-empty · `kind` optional literal `local`|`remote` · `tools[]` ⊂ builtin/MCP allowlist · `model`/`temperature`/`max_turns`/`timeout_mins`/`display_name`/`mcp_servers` optional. Exact field is `timeout_mins` (not `max_time_minutes`).

### 2. Per-subagent reasoning effort — shipped, enums differ
- Claude `effort`: `{low,medium,high,xhigh,max,int}` — **validated**, graceful on bad value. Resolves #31536: per-subagent effort IS shipped in 2.1.202, and `xhigh` is accepted.
- Codex `model_reasoning_effort`: `{none,minimal,low,medium,high,xhigh}` — **not locally validated** (agup must validate; bad value fails at API call).
- Both honor `xhigh`.

### 3. `@import` in instruction files — Claude ≈ Gemini, Codex is the outlier
- Claude `@/abs`: resolves, zero approval friction (C5, corroborated by *this* session — the composed `~/.claude/CLAUDE.md` `@`-imports base rules and their content is in-context). Max nesting depth: **open**.
- Gemini `@./rel` + `@/abs`: both resolve+inline, missing path = non-fatal `-d` error, **zero** approval friction (G2). Parity with Claude confirmed.
- Codex: resolves **no** imports (established, D3) → composed/inlined variant required regardless.

→ inline→reference (`@import`) switch is **safe for Claude and Gemini**; Codex still needs the composed pipeline. Reaffirms D3.

### 4. Project-scoped instruction/rule carriers (gates D6/O5)
| tool | native project carrier that actually loads | path/glob scoping? |
|---|---|---|
| Claude | **`.claude/rules/*.md` auto-scan** (proven live — see C1 correction) + project/nested `CLAUDE.md` | none (`globs:`/`applyTo:` inert) — always-on project-wide |
| Codex | project `AGENTS.md`, nested per-dir | per-directory (nested files), not glob |
| Gemini | project `GEMINI.md`, nested; or `context.fileName`→AGENTS.md (additive) | per-directory |

None has a per-*glob* scoped rules loader. All three deliver project rules through a **project-level file** (Claude uniquely also has a dedicated `rules/` dir). User-level rules apply globally with no path-scoping on any tool → **project-specific rules still require project-scoped delivery** (D6 local sync justified — see below).

### 5. Settings-write safety (gates D4) — both SAFE
- **Codex** `config.toml`: format-preserving **surgical** edits (`codex mcp add/remove` touched only its own block; top/inline/custom comments, unknown `agup_custom_marker` key, key order all survived). Plain `codex exec` never writes config (runtime state in sqlite). Unknown keys tolerated (X5).
- **Gemini** `settings.json`: comment/format-preserving **deep merge** via `comment-json` + per-key diff; retains unknown/custom keys (source-verified, G4). Caveats: normalizes to 2-space on any write it performs; runs targeted migrations on its own deprecated keys (leaves `.orig`); writes only when it changes a setting.

→ D4's ⚠ clears: agup can deep-merge-manage both. Zero-dep TOML remains an *implementation* concern (need format-preserving or append-only merge), not a tool-safety blocker.

### 6. Subagent discovery scope
- Codex: personal-only `~/.codex/agents/*.toml`. **Project `.codex/agents/` is inert** in 0.142.5 (cwd-subdir and git-root both → `NO_SUCH_AGENT`) (X3). → Codex local (project-scoped) subagents are **unsupported by the tool**.
- Codex guardrails (D7) confirmed with teeth: `AGENTS.override.md` **fully replaces** (not merges) the symlinked `AGENTS.md` (X1); `project_doc_max_bytes` default **32768 B PER-FILE**, truncation **silent** (X2).

---

## Per-tool verdicts (detail in report-<tool>.md)

**Codex** — all closed: X1 CONFIRMED (override full-replace) · X2 CONFIRMED (32768 B per-file, silent) · X3 PARTIAL/REFUTED (personal-only, invocable, `xhigh` valid, no local reasoning validation, no skill-misroute repro) · X4 CONFIRMED (AGENTS.md precedence, fallback per-dir) · X5 CONFIRMED-SAFE (surgical TOML).

**Claude** — Task0 CONFIRMED (`CLAUDE_CONFIG_DIR` isolates agents/skills/settings/state) · **C1 corrected → see below** · C2 CONFIRMED (unknown keys ignored, agent loads) · C3 CONFIRMED (`effort` validated {low,medium,high,xhigh,max,int}) · C4 DEFERRED (body→system-prompt, auth-blocked) · C5 PARTIAL-CONFIRMED (imports resolve, no friction; nesting depth open).

**Gemini** — G0 isolation via `HOME`-override (no config-dir flag exists) · G1 CONFIRMED (strict; whole-agent reject) · G2 CONFIRMED (`@./`+`@/abs`, no friction) · G3 CONFIRMED (`context.fileName` global, additive to GEMINI.md) · G4 CONFIRMED-SAFE (deep-merge retains unknown keys) · G5 CONFIRMED (slug + field schema).

### C1 CORRECTION (live evidence overrides tester verdict)
claude-tester concluded "Claude Code never scans ANY `rules/` dir." **This is a false negative.** This repo has **no `CLAUDE.md`** and no `@import` of rules anywhere, yet all three `.claude/rules/*.md` are loaded into this session (Claude's native "project instructions" labeling). The only possible carrier is a native **project-scope `.claude/rules/` auto-scan** — so the loader *does* exist. The tester's `--debug`/`init` channels do not report rule-file loading (and its auth was blocked, so no model-turn confirmation), so it read channel-silence as absence.

Corrected C1: project `.claude/rules/*.md` **auto-load, always-on**. What is genuinely **REFUTED** is per-*glob* path scoping (H2) — `globs:`/`applyTo:` frontmatter is inert; rules apply project-wide, not by matched path. User-scope `~/.claude/rules/` auto-load: **untested** (dir absent; user global rules currently delivered via `@import`).

---

## PRD impact

**Decisions**
- **D4 (settings full parity, incl. Codex TOML): CONFIRMED — flag cleared.** Both Codex (surgical) and Gemini (deep-merge, retains unknown keys) are safe to co-manage. Keep the zero-dep TOML editor format-preserving/append-only. Emit Gemini settings 2-space.
- **D6 (local sync re-founding): JUSTIFIED, premise reframed.** User-level rules have no path-scoping on any tool → project-specific rules need project-scoped delivery (not stale). Original "path-scoping is *broken*" framing is imprecise (it's absent, not broken); "no Codex/Gemini equivalent" is **stale** — both have project-scoped instruction files. Native project rule carriers: Claude `.claude/rules/`, Codex `AGENTS.md`, Gemini `GEMINI.md`. **Amend D6 local scope:** rules yes ×3; subagents ×**2** (Claude project `.claude/agents/`, Gemini `.gemini/agents/`) — **Codex project subagents are inert (X3), drop from local scope.**
- **D7 (guardrails): CONFIRMED with teeth.** (a) Codex `AGENTS.override.md` full-replace warn; (b) per-file 32768 B silent-truncation warn (per AGENTS.md file, not combined).
- D1/D3/D8: unaffected / reaffirmed (D3 by Codex no-import + append-only settings).

**Objectives / story #31**
- **O1:** amend story #31 Gemini premise to the **exact strict schema** in synthesis §1 (slug name, required description, tools allowlist, exact field names) — NOT "name+description only", NOT a permissive superset. Gemini adapter strips to recognized keys.
- **O2:** Gemini `@import` works (inline→reference safe); Claude frontmatter pass-through safe; document per-tool effort/reasoning enums (§2).
- **O3:** Codex budget-warn per-file @ 32768 B; override-shadow (full-replace) warn.
- **O4:** Gemini + Codex settings both safe to manage.
- **O5:** rules → project instruction carriers ×3; subagents ×2 (not Codex).
- **O6:** cite live verdicts to retire "only Claude has JSON settings" and the path-scoping premise.

## Residual open (do not block PRD)
- **C4** Claude subagent body→system-prompt injection: deferred (auth). Well-established behavior; low stakes. Close with an injected API key or interactively.
- **C5** max `@import` nesting depth: open (content-reaches-model already confirmed).
- **Gemini model turns**: blocked account-wide (dead free-tier client). agup Gemini e2e/`verify` needs API-key/Vertex auth or must assert on startup-phase behavior.
- **User-scope `~/.claude/rules/`** auto-load: untested (dir absent).
- Codex subagent→skill misroute (#18823): not reproduced in 0.142.5 (absence ≠ fixed).

## Teardown
All isolated homes removed; `agup-verify/report-*.md` retained as detail. Symlink tripwire matched for all three managed instruction files. Sandbox `agup-verify/` and `tmp/verify-backups/` pending removal on user OK.
