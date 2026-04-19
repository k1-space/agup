# agup v0.2 — compose+symlink sync

Replaces the v0.1 pointer-file approach with a compose → cache → symlink pipeline.

## Problem

v0.1 writes `~/.claude/CLAUDE.md` as a static file containing `@~/.config/agents/AGENTS.md`. Claude Code's tilde expansion in `@`-imports is an unfixed bug — imports silently fail. Sync reports `0 changed` every run. No cross-agent composition strategy that works.

## Solution

`agup sync` composes base + agent-specific instructions into a single self-contained file per agent, writes it to `~/.cache/agup/.out/<agent>/`, then ensures a symlink at the agent's expected config location.

## Canonical source layout

```
$AGENTS_HOME/
  base/
    instructions.md      ← base instructions (all agents)
    rules/               ← base rules
  claude/
    instructions.md      ← claude-specific additions
    rules/               ← claude-specific rules
    settings.json
```

## Cache output layout

```
~/.cache/agup/.out/
  claude/
    CLAUDE.md            ← composed file (agup writes, never edit)
```

## Symlinks

```
~/.claude/CLAUDE.md  →  ~/.cache/agup/.out/claude/CLAUDE.md
```

## Branch strategy

All phase PRs target `feat/compose-symlink-sync` (not `next`). When all phases pass, `feat/compose-symlink-sync` merges to `next` as one commit → one RC release. This avoids spamming RC versions.

```
next
└── feat/compose-symlink-sync
    ├── feat/phase-compose-adapter   → PR to feat/compose-symlink-sync
    ├── feat/phase-sync-rewrite      → PR to feat/compose-symlink-sync
    └── feat/phase-cleanup           → PR to feat/compose-symlink-sync
```

## Phases

- [v0.2 Phase 1 — composeInstructions + AgentAdapter](v0.2-phase-1-compose-adapter.md)
- [v0.2 Phase 2 — Sync rewrite](v0.2-phase-2-sync-rewrite.md)
- [v0.2 Phase 3 — Cleanup](v0.2-phase-3-cleanup.md)

## Scope

- v0.2 ships Claude Code only. Codex + Gemini adapters are stubs.
- `overlay` and `clean` commands are removed in phase 9.
- Settings deep-merge strategy is unchanged.

## Working pattern (one phase = one loop)

For each phase, follow this loop exactly. Do not skip steps.

```
1. CREATE branch `feat/<slug>` from `feat/compose-symlink-sync`
2. IMPLEMENT (agup-implementer agent with ISSUE_NUMBER)
     → reads plan file path from the issue body
     → TDD: red → green → refactor, one acceptance item at a time
     → bun run check green locally before any commit
     → atomic conventional commits
3. VERIFY locally — run bun run check, manually test CLI if user-facing
4. PUSH + open PR targeting `feat/compose-symlink-sync` (NOT next, NOT main)
5. REVIEW (agup-reviewer agent)
     → provide: PR_NUMBER
     → reviewer fetches gh pr diff locally for full context
     → posts ONE GitHub review with inline line-anchored comments for all findings ≥ 80
     → inline comments are mandatory — unanchored-only reviews are a bug in the reviewer
     → verdict: REQUEST_CHANGES or COMMENT (never APPROVE on own PR)
6. If REQUEST_CHANGES → FIX (agup-fixer agent)
     → addresses each comment minimally, replies with what changed
     → bun run check green after each fix commit
     → GOTO step 5 (re-review with SINCE_COMMIT = first review SHA)
7. If no findings → MERGE PR into feature/v0.2
8. NEXT phase starts at step 1
```

When all phases merged into `feature/v0.2` and verified end-to-end → merge `feature/v0.2` → `next` (one RC release).

## References

- PRD: GitHub issue #13
- Domain model: `docs/CONTEXT.md`
- Code standards: `CODE_STANDARDS.md`
- Test standards: `.claude/standards/tests.md`
