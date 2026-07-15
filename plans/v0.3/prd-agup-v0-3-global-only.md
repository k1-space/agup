---
date: 26-07-08
epic: plans/v0.3/epic-agup-v0-3-global-only.md
attachments:
  - artifacts/2a8d2cc7f4c2-research-global-config-surfaces.md   # surface findings (docs)
  - plans/v0.3/impl-notes-agup-v0-3-global-only.md              # delivery/implementation detail
status: draft
confidence: high
---

# PRD: agup v0.3 — Global Agent-Surface Parity

## Goal
One canonical source, one command, every tool in sync. Editing a single canonical artifact
regenerates every supported **global** configuration surface of Claude Code, Codex, and Gemini
in each tool's native format — no per-tool file hand-maintained, no silent loss.

## Scope
Surfaces delivered, at each tool's global (all-projects) scope: **instructions, rules,
settings, subagents, hooks, permissions**.
Deferred: skills, commands, MCP.

## Requirements
- **Single-source propagation.** One edit to a canonical artifact + one `agup sync` updates
  every supporting tool's global file for that surface.
- **Native fidelity.** Each tool loads the synced file with no manual fixup.
- **Idempotent.** Re-running on unchanged source changes nothing.
- **No hand-maintained files.** After the first sync, every covered file is agup-managed or
  explicitly foreign-and-untouched.
- **No silent loss.** Any tool-side mechanism that would silently defeat the sync (shadowing,
  truncation) emits a warning.
- **Clean divergence.** A canonical value one tool cannot accept fails only that tool with a
  clear message; the other tools still sync.

## Success Metrics
| Metric | Baseline | Target |
|---|---|---|
| Hand-maintained files across covered surfaces × 3 tools | many | 0 |
| Actions to propagate one change everywhere | N per-tool edits | 1 edit + 1 command |
| Writes on unchanged re-run | — | 0 |
| Known silent-defeat conditions that warn | 0 | all |

## Acceptance Criteria (product-observable)
1. Editing one canonical subagent + `agup sync` updates all three tools' global subagent files;
   a second run changes nothing.
2. A canonical settings / hook / permission change propagates to each tool's global config;
   re-run is idempotent (no duplicated entries).
3. Each covered surface loads in its tool with no manual edit.
4. A known silent-defeat condition (Codex override-shadow, byte-budget) produces a warning;
   below threshold it does not.
5. A canonical value unsupported by one tool fails only that tool with a clear message; the
   others still sync.
6. No covered surface requires a hand-maintained per-tool file.

## Non-Goals
- Skills, commands, MCP.
- Local / per-project delivery.
- Subagent body content.
- Docker-sandbox bootstrapping (v0.4).

## Unresolved
- Confirm each tool actually loads its synced surface (native-fidelity check per surface).
