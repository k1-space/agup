# Phase 2 — `agup sync` (global)

## Persona

Wear the `agup-implementer` hat (`.claude/agents/agup-implementer.md`) for writing code + tests. Self-review with `agup-reviewer` (`.claude/agents/agup-reviewer.md`). Address comments with `agup-fixer` (`.claude/agents/agup-fixer.md`). End of phase = one PR, `bun run check` green.

## Goal

`agup sync` materializes the canonical source at `~/.config/agents/` into each AI tool's global config location (`~/.claude/`, `~/.codex/`, `~/.gemini/`). Idempotent. Does not manage skills (skillshare owns those).

## Canonical source layout (prerequisite)

```
~/.config/agents/
├── AGENTS.md                    tool-agnostic instructions
├── STANDARDS.md                 reviewer rubric + index of topic rules
├── rules/
│   └── testing.rules.md         topic-scoped rules (one per topic)
├── overrides/
│   ├── claude.md                Claude-specific additions
│   ├── codex.md
│   └── gemini.md
├── hooks/
│   └── *.sh                     hook scripts (optional)
└── settings/
    ├── claude.json              settings template
    ├── codex.json
    └── gemini.json
```

## Target layout per tool

### Claude Code (`~/.claude/`)

- `~/.claude/CLAUDE.md` — thin wrapper with sentinel + imports: `@~/.config/agents/AGENTS.md` and `@~/.config/agents/overrides/claude.md`.
- `~/.claude/rules/` — each file symlinked from `~/.config/agents/rules/*.rules.md` (Claude Code loads `~/.claude/rules/*.md` automatically).
- `~/.claude/hooks/` — each file symlinked from `~/.config/agents/hooks/` (only if present; optional).
- `~/.claude/settings.json` — deep-merged from `~/.config/agents/settings/claude.json` + any user-edited keys. Arrays concat + dedupe.

### Codex (`~/.codex/`)

- Confirm target filename at build time (likely `AGENTS.md` or `instructions.md`). Symlink or wrapper from `~/.config/agents/AGENTS.md` + `~/.config/agents/overrides/codex.md`.

### Gemini CLI (`~/.gemini/`)

- Same treatment; confirm filename at build time.

## Steps

1. Resolve canonical source path: `$AGENTS_HOME` env → `--home` flag → default `~/.config/agents/`.
2. Backup existing global files once per run: `~/.claude/CLAUDE.md` → `~/.local/state/agup/backups/<timestamp>/CLAUDE.md`, same for settings.json.
3. For each tool (Claude in v1; Codex + Gemini behind `--tool` flag, default all):
   a. Write/replace wrapper files with sentinel `# agup: global` as first line.
   b. Ensure rule/hook symlink dir exists; create any missing symlinks; remove stale agup-owned symlinks.
   c. Merge settings JSON: deep merge canonical into existing; arrays concat + dedupe. Write with sentinel comment as separate metadata file (JSON can't host `#` comments) — store the sentinel list in `~/.local/state/agup/managed-files.json`.
4. Skip files that already match the target (no-op rewrite) to keep mtimes stable.
5. Record every file agup touched in `~/.local/state/agup/managed-files.json` so `clean` can roll back.

## Flags

- `--dry-run` — print planned actions, write nothing.
- `--tool claude|codex|gemini` — restrict to one tool (default: all).
- `--force` — overwrite existing files even if they don't carry the agup sentinel.
- `--home <path>` — override canonical source.

## Acceptance

- Empty `~/.claude/` + full `~/.config/agents/`: `agup sync` populates CLAUDE.md, rules/, hooks/, settings.json correctly.
- Re-run is a no-op (no mtime changes, no stdout diff beyond "0 changed").
- Editing `~/.config/agents/overrides/claude.md` and re-running: changes visible via `~/.claude/CLAUDE.md` imports.
- `--dry-run` never writes.
- `--tool claude` leaves `~/.codex/` and `~/.gemini/` untouched.
- Existing non-agup hand-written `~/.claude/CLAUDE.md` without sentinel: skipped with warning unless `--force`.
- Manifest `~/.local/state/agup/managed-files.json` lists every file agup created or modified.

## Notes

- Prefer symlinks to copies everywhere markdown is involved — canonical edits propagate instantly.
- Settings merge is the one place copies are mandatory. Never symlink `~/.claude/settings.json`; it's not safe to edit on both ends.
- Skills are out of scope — skillshare manages `~/skills/ → ~/.claude/skills/`.
