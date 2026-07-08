---
slug: agup-v0-3-global-only
status: ready
blocked_by: []
blocks: []
migration: none
tracker_ids: {github: 63}
prd: plans/v0.3/prd-agup-v0-3-global-only.md
attachments:
  - artifacts/2a8d2cc7f4c2-research-global-config-surfaces.md
  - plans/v0.3/impl-notes-agup-v0-3-global-only.md
---

# agup v0.3 — Global Agent-Surface Parity

## Problem
Editing one agent-config concept means hand-editing every tool's file in every tool's format.
Subagents, hooks, and permissions are unmanaged; a change to one is copied by hand into three
tools. Some tool mechanisms silently drop or shadow content, so a successful-looking sync can
leave an agent misconfigured with zero signal.

## Outcome / Definition of Done
- Every covered global surface (instructions, rules, settings, subagents, hooks, permissions)
  of all three tools regenerates from one canonical source, in native format.
- One canonical edit + one `agup sync` propagates everywhere; re-run changes nothing.
- No hand-maintained per-tool file remains.
- Every known silent-defeat condition warns.

## Use-Case Narrative
- **Actor:** the operator maintaining one canonical agent-config source for Claude, Codex, Gemini.
- **Goal:** edit one canonical artifact and have every covered global surface of all three
  tools regenerate in native format, with nothing hand-maintained and a clear signal wherever
  a surface can't be delivered.
- **Main scenario:**
  1. Operator edits a canonical artifact — a subagent, a rule, a setting, a hook, a permission.
  2. Runs `agup sync`. Every covered global surface of all three tools regenerates.
  3. Each tool loads its regenerated config natively on next run.
  4. The sync warns on any silent-defeat condition it detects.
- **Variations:**
  - **Adoption:** a stale hand-materialized file at a managed name is overwritten to generated
    content; foreign files are untouched.
  - **Clean divergence:** a canonical value one tool can't accept fails only that tool with a
    clear message; the others still sync.

## Story Index
Deliverable slices — each independently demoable.

| Story slug | Delivers | Status |
|---|---|---|
| `subagents-global` | Subagents sync from one canonical source to all three tools' global dirs in native format, idempotent | todo |
| `hooks-global` | Hooks sync to each tool's global config, idempotent (no duplicated entries) | todo |
| `permissions-global` | Permissions sync to each tool's global config | todo |
| `guardrails-silent-defeat` | Sync warns on Codex override-shadow + byte-budget truncation | done (revisit) |
| `settings-global` | Settings parity for all three tools' global config | done |

## Risks / Open questions
- Native-fidelity per surface — confirm each tool loads its synced file (subagents, hooks,
  policies) rather than assuming it.
- Effort/enum values diverge across tools — divergence must fail cleanly, not silently drop.
