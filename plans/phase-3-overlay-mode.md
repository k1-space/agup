# Phase 4 — `overlay` mode

## Goal

`agup overlay [--only <tool,tool>] [--name <slug>]` adds a personal layer to a team repo (like `~/workspace/heyflow/monorepo`) without touching team-committed files. Writes only `*.local.*` and uses `.git/info/exclude` (machine-local, not committed).

## Steps

1. Detect team state: if root `CLAUDE.md`, `AGENTS.md`, or `.claude/settings.json` is tracked by git (not gitignored), switch to overlay mode automatically.
2. Resolve slug (same as `new`).
3. Look up per-project dir `~/.config/agents/projects/<slug>/` for project-specific overrides (may not exist).
4. Generate personal-only files:
   - `CLAUDE.local.md` (copy, sentinel-tagged) = `@~/.config/agents/overrides/claude.md` + (if exists) `@~/.config/agents/projects/<slug>/overrides/claude.md`.
   - `.claude/settings.local.json` (copy) = deep-merged from `~/.config/agents/settings/claude.json` + per-project override. Arrays like `permissions.allow` concat, not replace.
   - Codex/Gemini equivalents: skip if no team AGENTS.md override needed; else write `AGENTS.local.md` and append import in user-shell `.aliases` (or similar) — confirm at build time.
5. Append generated file paths to `.git/info/exclude` (idempotent; skip if line already present). Never modify `.gitignore`.
6. Do NOT touch: `.claude/agents/`, `.claude/settings.json`, `CLAUDE.md`, `AGENTS.md`, or any other team-committed file.

## Acceptance

- On `~/workspace/heyflow/monorepo` (team repo): `agup overlay --name heyflow-monorepo --dry-run` lists only `CLAUDE.local.md`, `.claude/settings.local.json`, and `.git/info/exclude` entries — nothing else.
- Running without `--dry-run`: team files unchanged (`git status` clean for tracked files); personal files present and ignored.
- `cat .git/info/exclude` includes `CLAUDE.local.md` and `.claude/settings.local.json`.
- Sentinel on first line of each generated file.
- Re-run is idempotent: skip + warn on existing; no duplicate exclude entries.

## Notes

- Deep-merge strategy for JSON: arrays concat + dedupe; objects recurse; scalars overwrite (personal wins).
- If team repo has no per-project dir under `~/.config/agents/projects/`, just use the global overrides. Prompt to create one on first overlay.
