# Phase 3 — `init` mode

## Goal

`agup init [--only <tool,tool>] [--name <slug>]` scaffolds a fresh personal repo with symlinks/copies generated from `~/.config/agents/`.

## Steps

1. Resolve project slug: `--name` flag, else prompt, then save to `.git/info/agup-project-slug`.
2. Detect `--only` filter (default `claude,codex,gemini`).
3. For each enabled tool, write generated files (all start with sentinel `# agup: <slug>`):
   - **Claude**: `CLAUDE.md` (copy, thin wrapper importing `@~/.config/agents/AGENTS.md` + `@~/.config/agents/overrides/claude.md`); `.claude/settings.json` (copy from `~/.config/agents/settings/claude.json`).
   - **Codex**: `AGENTS.md` (symlink → `~/.config/agents/AGENTS.md`).
   - **Gemini**: `GEMINI.md` (symlink → `~/.config/agents/AGENTS.md`; confirm at build time if Gemini reads `GEMINI.md` or `AGENTS.md`).
4. Append personal-file patterns to `.gitignore` (`CLAUDE.local.md`, `.claude/settings.local.json`, etc.).
5. Conflict handling: skip + warn on existing target; `--force` replaces.
6. `--dry-run` prints actions, writes nothing.

## Acceptance

- On a fresh git repo: `agup init --name test-repo` creates `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.claude/settings.json` with correct sentinels.
- `readlink AGENTS.md` → `~/.config/agents/AGENTS.md`; editing `~/.config/agents/AGENTS.md` visible via the symlink.
- `CLAUDE.md` first line is `# agup: test-repo`; content imports `@~/.config/agents/AGENTS.md`.
- `cat .git/info/agup-project-slug` → `test-repo`.
- `.gitignore` contains the appended patterns.
- Re-running skips (no duplicate writes); `--force` overwrites.
- `--only claude` creates only Claude files, skips Codex/Gemini.
