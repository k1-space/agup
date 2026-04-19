# agup — master plan

`agup` is a Bun + TypeScript CLI that materializes tool-specific agent-instruction files in each repo from a canonical source at `~/.config/agents/`. Supports Claude Code (v1 primary); Codex and Gemini CLI follow.

- Scope 1 (primary): personal usage in own projects.
- Scope 2: overlay a personal layer on team repos (e.g., `~/workspace/heyflow/monorepo`) without touching team-committed files.

## Phases

One agent, one session, all phases. No ralph loop, no role split. The implementer reads `PLAN.md`, walks `plans/phase-1..6.md` in order, and ships the full CLI end-to-end. Each phase has goal + steps + acceptance; between phases, run `bun run check` green before moving on.

1. **[CLI scaffold](plans/phase-1-cli-scaffold.md)** — Bun TypeScript project at `~/workspace/lab/agup/` (mise + lefthook + oxlint + oxfmt + bun test), same shape as plog.
2. **[`init` mode](plans/phase-2-init-mode.md)** — scaffold fresh personal repos from the canonical source.
3. **[`overlay` mode](plans/phase-3-overlay-mode.md)** — add personal layer to team repos without touching team files.
4. **[`sync` and `clean`](plans/phase-4-sync-clean.md)** — idempotent re-apply + sentinel-based removal.
5. **[chezmoi + XDG](plans/phase-5-chezmoi.md)** — `~/.config/agents/` managed by chezmoi; CLI reads `$AGENTS_HOME` override.
6. **[Smoke + docs](plans/phase-6-smoke-docs.md)** — verify on a personal repo and on `~/workspace/heyflow/monorepo`; write usage docs.

## Global decisions

| Decision             | Value                                                                                             |
|----------------------|---------------------------------------------------------------------------------------------------|
| v1 target tool       | Claude Code. Codex + Gemini CLI are v2+.                                                          |
| CLI language         | Bun + TypeScript; toolchain identical to plog (mise + lefthook + oxlint + oxfmt + bun test).      |
| CLI source           | `~/workspace/lab/agup/` (this repo).                                                              |
| Installed binary     | `~/.local/bin/agup` (symlink to built binary).                                                    |
| State dir            | `~/.local/state/agup/` (known-projects index, caches).                                            |
| Canonical source     | `~/.config/agents/` (XDG). Override via `$AGENTS_HOME` or `--home`.                               |
| Project slug         | `<org>-<repo>` via `--name`, cached in `.git/info/agup-project-slug`.                             |
| Conflict on target   | Skip + warn. `--force` overwrites.                                                                |
| Placement            | Mixed — symlinks for rules/markdown, copies for settings JSON.                                    |
| Personal agents      | Skillshare owns `~/skills/`; `agup` never touches team `.claude/agents/`.                         |
| Team-file safety     | `overlay` writes only `*.local.*` files and `.git/info/exclude` entries; never touches committed. |
| Uninstall            | `agup clean`: removes only files starting with `# agup: <slug>` sentinel; strips exclude block.   |
| Sync detection       | Always regenerate (idempotent).                                                                    |

## Canonical source layout (prerequisite — already seeded)

`~/.config/agents/` contains:

```
AGENTS.md                 tool-agnostic canonical instructions
CODE_STANDARDS.md         shared coding standards + reviewer rubric
.claude/rules/            Claude-native path-scoped rules (e.g., tests.md)
.claude/skills/           skills available to Claude Code (9 seeded)
overrides/                per-tool overrides: claude.md, codex.md, gemini.md
settings/                 per-tool settings JSON templates
projects/<slug>/          per-team-project overlays (same layout)
```

Managed by chezmoi (no local `.git/` inside). `agup` reads this tree; never writes to it.

## Reference files in this repo (the implementer must read)

- **`CODE_STANDARDS.md`** — coding standards + reviewer rubric. Enforced on every commit.
- **`.claude/standards/tests.md`** — test rules (TST-1..22 + golden rule). Referenced from `CODE_STANDARDS.md`.
- **`.claude/skills/tdd/SKILL.md`** — TDD workflow: deep modules, interface design, mocking, refactoring. Follow this throughout implementation.

## External references

- **Bun CLI scaffold to mirror (mise + lefthook + tsconfig + bunfig + oxlint + oxfmt):** `/Users/k1/Logbook/` (files only — `package.json`, `tsconfig.json`, `lefthook.yml`, `.mise.toml`, `bunfig.toml`, `.oxlintrc.json`, `.prettierignore`).
- **Target team repo for overlay smoke test:** `~/workspace/heyflow/monorepo`.
- **Global personal CLAUDE.md:** `~/.claude/CLAUDE.md`.

## Open questions (resolve at build time)

- Gemini CLI: reads `GEMINI.md` or `AGENTS.md`? (v2 concern; v1 ignores.)
- Codex: nested `AGENTS.md` override semantics for monorepo.
- Settings JSON merging: deep-merge; `permissions.allow` arrays concat + dedupe.
- `.git/info/exclude` survival across `git clean -fdx`? If not, add `agup re-exclude`.
