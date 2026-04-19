# Phase 3 — `agup overlay` (per-project personal local)

## Persona

Wear the `agup-implementer` hat (`.claude/agents/agup-implementer.md`) for writing code + tests. Self-review with `agup-reviewer` (`.claude/agents/agup-reviewer.md`). Address comments with `agup-fixer` (`.claude/agents/agup-fixer.md`). End of phase = one PR, `bun run check` green.

## Goal

`agup overlay [--tool <t>]` drops personal local files into a team repo. Only `CLAUDE.local.md` + `.claude/settings.local.json` (+ tool equivalents). Never modifies team-committed files. Entries go to `.git/info/exclude`, not `.gitignore`.

## Steps

1. Derive slug from the absolute cwd path: replace every `/` and `.` with `-` (e.g. `/Users/k1/workspace/heyflow/monorepo` → `-Users-k1-workspace-heyflow-monorepo`). Mirrors Claude Code's `~/.claude/projects/`. No cache file.
2. Look up per-project dir `~/.config/agents/projects/<slug>/` for project-specific overrides (may not exist; fall back to global).
3. Generate personal-only files (each with `# agup: <slug>` sentinel as first line):
   - `CLAUDE.local.md` = `@~/.config/agents/overrides/claude.md` + (if exists) `@~/.config/agents/projects/<slug>/overrides/claude.md`.
   - `.claude/settings.local.json` = deep-merge `~/.config/agents/settings/claude.json` + per-project override. Arrays concat + dedupe.
   - Codex/Gemini equivalents (v2).
4. Append generated paths + the exclude-marker block to `.git/info/exclude` (idempotent; delimited by `# agup begin <slug>` / `# agup end <slug>`).
5. Record in `~/.local/state/agup/managed-files.json`.
6. Never touch: `CLAUDE.md`, `AGENTS.md`, `.claude/settings.json`, `.claude/agents/`, or any other team-committed file.

## Acceptance

- On `~/workspace/heyflow/monorepo` (team repo): `agup overlay --dry-run` lists only `CLAUDE.local.md`, `.claude/settings.local.json`, and `.git/info/exclude` entries — nothing else. Slug = `-Users-k1-workspace-heyflow-monorepo`.
- Running without `--dry-run`: team files unchanged (`git status` clean for tracked files); personal files present and ignored.
- `cat .git/info/exclude` includes `CLAUDE.local.md` and `.claude/settings.local.json`.
- Sentinel on first line of each generated file.
- Re-run is idempotent: skip + warn on existing; no duplicate exclude entries.

## Notes

- Deep-merge strategy for JSON: arrays concat + dedupe; objects recurse; scalars overwrite (personal wins).
- If team repo has no per-project dir under `~/.config/agents/projects/`, just use the global overrides. Prompt to create one on first overlay.
