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

- [v0.2 Phase 1 — composeInstructions + AgentAdapter](v0.2-phase-1-compose-adapter.md) ✓
- [v0.2 Phase 2 — Sync rewrite](v0.2-phase-2-sync-rewrite.md) ✓
- [v0.2 Phase 3 — Cleanup](v0.2-phase-3-cleanup.md) ✓
- [v0.2 Phase 4 — Annotation refactor](v0.2-phase-4-annotations.md)
- [v0.2 Phase 5 — Rule frontmatter + loading strategy](v0.2-phase-5-rule-frontmatter.md)

## Scope

- v0.2 ships Claude Code fully. Codex + Gemini adapters added in phase 5 (inline strategy).
- `overlay` and `clean` commands removed in phase 3 ✓.
- Settings deep-merge strategy unchanged.
- Annotations: HTML comments only — no visible markdown headings in composed files (ADR 0001).

## How to call each agent

Before invoking any agent, resolve these values:
```bash
REPO=$(gh repo view --json nameWithOwner -q .nameWithOwner)
DIFF=$(gh pr diff $PR_NUMBER --repo $REPO)
CRITERIA=$(gh issue view $ISSUE_NUMBER --repo $REPO --json body -q .body)
```

### agup-implementer
```
ISSUE_NUMBER=<n>
REPO=<owner/repo>
```
The issue body contains the plan file path, base branch, acceptance criteria, and goal.
Agent creates a branch, implements via TDD, opens a PR against the base branch from the issue.

### agup-reviewer
```
PR_NUMBER=<n>
REPO=<owner/repo>
DIFF=<paste gh pr diff output>
PHASE_CRITERIA=<paste issue body>
SINCE_COMMIT=<sha>   ← re-review only; also paste prior findings
```
Agent checks CI status first (exits if failing), reviews diff against criteria + standards,
posts ONE `gh pr comment`, adds `approved` label + checks test plan boxes on LGTM.

### agup-fixer
```
PR_NUMBER=<n>
REPO=<owner/repo>
```
Agent reads review comments from GitHub, fixes each minimally, replies with what changed,
pushes fixup commits. After fixing → re-invoke agup-reviewer with SINCE_COMMIT.

## Working pattern (one phase = one loop)

For each phase, follow this loop exactly. Do not skip steps.

```
1. CREATE branch `feat/<slug>` from `feat/compose-symlink-sync`
2. IMPLEMENT — invoke agup-implementer with ISSUE_NUMBER + REPO
3. PUSH + open PR targeting `feat/compose-symlink-sync` (NOT next, NOT main)
4. REVIEW — pre-fetch DIFF + CRITERIA, invoke agup-reviewer with all context inline
   → reviewer posts findings as a PR comment (file:line, criterion, problem, suggestion)
5. If findings → invoke agup-fixer with PR_NUMBER + REPO
     → after fixer pushes → re-invoke agup-reviewer with SINCE_COMMIT
6. If LGTM → run /qa against every acceptance criterion on the issue
   → QA runs the real code end-to-end (not just the test suite) using temp dirs
   → post QA results as a PR comment
7. MERGE PR into feat/compose-symlink-sync
8. On feat/compose-symlink-sync: reopen issue, check off every verified criterion, close issue
9. NEXT phase starts at step 1
```

When all phases merged into `feat/compose-symlink-sync` → merge to `next` (one RC release).

> **HARD STOP — NEVER merge any branch without explicit user instruction.** Do not merge PRs, feature branches, or any ref as part of autonomous work. Merges are human-triggered only.

## References

- PRD: GitHub issue #13
- Domain model: `docs/CONTEXT.md`
- Code standards: `CODE_STANDARDS.md`
- Test standards: `.claude/standards/tests.md`
