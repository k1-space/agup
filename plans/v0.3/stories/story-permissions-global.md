---
slug: permissions-global
parent: agup-v0-3-global-only
use_case_ref: "main scenario, steps 1–2"
type: behavioral
status: ready
blocked_by: [subagents-global]
blocks: []
related: [hooks-global]
migration: none
tracker_ids: {github: 66}
---

# Sync permissions to every tool's global config

## Goal
As the operator maintaining one canonical agent-config source, I want a permission edit synced to
Claude, Codex, and Gemini's global config in one `agup sync`, so that no per-tool permission file is
hand-maintained and every agent enforces the same guardrails.

## Context
Permissions are per-agent settings **content**, not cross-agent canonical (impl-notes:34-35). Unlike
subagents (one `base/subagents/*.md` → all three), a permission change is edited in each tool's own
canonical settings source and rides the existing settings merge (`sync.ts:123-135`):

- **Claude** — `permissions` block in canonical `claude/settings.json` → `~/.claude/settings.json`
  via `mergeJsonSettings`. Already present today (`~/.config/agents/claude/settings.json:6-280`:
  `allow`/`deny` string arrays + scalar `defaultMode`).
- **Codex** — approval/sandbox keys in canonical `codex/config.toml` → `~/.codex/config.toml` via
  `mergeCodexConfig` (surgical TOML). Not yet in the canonical source — new content.
- **Gemini** — keys in canonical `gemini/settings.json` → `~/.gemini/settings.json` via
  `mergeJsonSettings`, **plus** a net-new file target `~/.gemini/policies/*.toml` — the only
  brand-new file target in v0.3 (impl-notes:30,35). No code writes it today (zero `policies` refs in
  `src/`).

Permission `allow`/`deny` are string arrays, so `deepMergeJson`'s `includes`-dedup (`fs.ts:52-57`)
already keeps them idempotent — unlike the object-array hooks that break it (that fix is hooks-global's).

## Acceptance Criteria
1. A canonical permission edit + `agup sync` propagates to all three globals: Claude
   `~/.claude/settings.json`, Codex `~/.codex/config.toml`, Gemini `~/.gemini/settings.json` **and**
   the net-new `~/.gemini/policies/*.toml`.
2. Re-run on unchanged source writes nothing: no duplicated `allow`/`deny` entry, no rewritten
   in-place TOML value, no rewritten policy file (`writeFileIfChanged` short-circuits on equal bytes).
3. Each tool loads its synced permissions natively on next run — no manual fixup; Gemini reads
   `policies/*.toml` as a policy source.

## Orientation
Settings seam permissions ride, and that the new Gemini policies target extends:
- Settings write block — `sync.ts:123-135` (reads `settingsSource`/`settingsTarget`, applies
  `settingsMerge`, `writeFileIfChanged`).
- Adapter settings fields — `adapter.ts:23-24` (`settingsSource`/`settingsTarget`), `adapter.ts:29`
  (`settingsMerge`). Gemini wiring — `adapter.ts:94-96`.
- Merge strategies — `mergeJsonSettings` (`fs.ts:71-75`) → `deepMergeJson` (`fs.ts:46-65`, array
  dedup `52-57`); `mergeCodexConfig` (`codex-config.ts:136-146`).
- Precedent for a per-slug global file-writer (the shape a `policies/*.toml` writer mirrors) —
  `materializeGlobalSubagents` (`sync.ts:140-171`) + adapter `globalSubagentsDir`/`globalSubagentFile`
  (`adapter.ts:39-42`). The current adapter carries exactly one settings target per tool, so Gemini's
  second target is genuinely net-new machinery.

Impl-notes anchors verified against code, all correct: `fs.ts:52-57` (array dedup), `adapter.ts:39-42`
(global-subagent fields), `sync.ts:140` (`materializeGlobalSubagents`), permissions row impl-notes:30.

## Out of scope
- Subagents → `subagents-global`.
- Hooks → `hooks-global`, which also **owns** the structural object-array-dedupe fix in
  `deepMergeJson`; permission string-arrays already dedup, so this story consumes that fix, doesn't
  spec it.
- Codex override-shadow + byte-budget warnings → `guardrails-silent-defeat`.
- Subagent body content; local / per-project delivery (PRD Non-Goals).

## Resolved questions
- **Gemini `policies/*.toml` schema + load semantics** — confirmed via
  `geminicli.com/docs/reference/policy-engine`. Rules are TOML array-of-tables:
  `[[rule]]` with `toolName`, `commandPrefix`/`argsPattern`, `decision`
  (`allow`/`deny`/`ask_user`), `priority` (0-999), optional `interactive`/`modes`. Location is
  `~/.gemini/policies/*.toml` (User tier) — **"any filename ending in `.toml`; all such files in
  this directory will be loaded and combined."** So the canonical source is its own dedicated file
  (e.g. `gemini/policies/agup.toml`), not derived from `gemini/settings.json`. Note: the Workspace
  (project-level) tier is currently non-functional upstream (gemini-cli issue #18186) — global-only
  is the only tier that works today, which matches this story's scope anyway.
- **Adapter shape for Gemini's second target** — a per-file writer modeled on
  `materializeGlobalSubagents` (`sync.ts:140-171`) + `globalSubagentFile` (`adapter.ts:39-42`), NOT
  a merge triple. Because Gemini loads and combines *all* `.toml` files in the policies directory
  at runtime, agup only needs to drop its own attributed file verbatim — `writeFileIfChanged`
  alone gives idempotency, no `deepMergeJson`-style structural merge needed (unlike hooks/settings,
  which merge into a file the user may also hand-edit).
- **Codex permission keys in canonical `codex/config.toml`** — confirmed legitimate via
  `developers.openai.com/codex/config-reference.md`: `approval_policy` (+ `.granular.*`),
  `sandbox_mode`, and `sandbox_workspace_write.{writable_roots,network_access,
  exclude_tmpdir_env_var,exclude_slash_tmp}` are documented top-level scalar/table keys. These fit
  the existing `mergeCodexConfig` surgical scalar-key merge (not array-of-tables like hooks) — safe
  to add. Watch one risk: `sandbox_workspace_write.writable_roots` is a TOML inline array
  (`array<string>`); `codex-config.ts`'s `valueSpanLength` bare-token regex (`^[^\s#]+`) stops at
  the first whitespace, which would truncate a multi-element inline array like
  `["a", "b"]` mid-value. Verify this during impl before relying on it for that key; a single-root
  array or a quoted-string scalar sidesteps it, but a real multi-root array needs a token-span fix
  first.
- **"One canonical edit" = three per-tool edits framing** — confirmed consistent with the epic's
  main scenario (`epic-agup-v0-3-global-only.md:35`): "Operator edits a canonical artifact — a
  subagent, a rule, a setting, a hook, **a permission**" lists permission as its own per-artifact
  edit, not a single shared artifact like subagents (which the epic states explicitly syncs "from
  one canonical source to all three tools"). No conflict — this story's framing is correct as
  written.
