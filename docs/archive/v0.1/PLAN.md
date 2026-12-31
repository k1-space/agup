# agup — master plan

`agup` is a Bun + TypeScript CLI that keeps your AI-agent tools (Claude Code, Codex, Gemini CLI) in sync with a single canonical source at `~/.config/agents/`.

Same pattern skillshare uses for skills/agents — one source, materialized into every tool's expected location.

## Scope

- **Primary — global sync.** Canonical source → `~/.claude/`, `~/.codex/`, `~/.gemini/`. Rules, hooks, settings, per-tool overrides.
- **Secondary — per-project personal local overlay.** Drops `CLAUDE.local.md` + `.claude/settings.local.json` into a team repo. Registers them in `.git/info/exclude` (never touches committed files).

## Phases

Read `PLAN.md`, walk `plans/phase-1..6.md` in order, run `bun run check` green between phases.

1. **[CLI scaffold](plans/phase-1-cli-scaffold.md)** — Bun TypeScript project (mise + lefthook + oxlint + oxfmt + bun test). Stub subcommands: `sync`, `overlay`, `clean`.
2. **[`sync` — global](plans/phase-2-sync-global.md)** — canonical source → `~/.claude/`, `~/.codex/`, `~/.gemini/`. Wrappers, symlinks, settings merge. The primary command.
3. **[`overlay` — per-project local](plans/phase-3-overlay-mode.md)** — drop `CLAUDE.local.md` + `.claude/settings.local.json` into a repo, register in `.git/info/exclude`.
4. **[`clean`](plans/phase-4-clean.md)** — sentinel-based removal, global or per-project.
5. **[chezmoi + `$AGENTS_HOME`](plans/phase-5-chezmoi.md)** — canonical tree managed by chezmoi; CLI reads `$AGENTS_HOME` / `--home` override.
6. **[Smoke + docs](plans/phase-6-smoke-docs.md)** — global sync on this machine; overlay on `~/workspace/heyflow/monorepo`; user-facing README.

## Global decisions

| Decision           | Value                                                                                                    |
|--------------------|----------------------------------------------------------------------------------------------------------|
| v0.1 target tools    | Claude Code (primary). Codex + Gemini CLI follow.                                                        |
| CLI language       | Bun + TypeScript; toolchain identical to plog (mise + lefthook + oxlint + oxfmt + bun test).             |
| CLI source         | `~/workspace/lab/agup/` (this repo).                                                                     |
| Installed binary   | `~/.local/bin/agup` (symlink to built binary).                                                            |
| State dir          | `~/.local/state/agup/` (known-projects index, sync log).                                                  |
| Canonical source   | `~/.config/agents/` (XDG). Override via `$AGENTS_HOME` or `--home`.                                       |
| Project slug       | Derived from absolute repo path: replace `/` and `.` with `-` (e.g. `/Users/k1/workspace/heyflow/monorepo` → `-Users-k1-workspace-heyflow-monorepo`). Mirrors Claude Code's `~/.claude/projects/` naming. No `--name` flag; no cache file needed. |
| Placement          | Mixed — symlinks for markdown/rules/hooks, copies for settings JSON (must merge, not just overwrite).    |
| Team-file safety   | `overlay` writes only `*.local.*` files + `.git/info/exclude`; never touches committed files.             |
| Conflict on target | Skip + warn; `--force` overwrites. `--dry-run` prints actions only.                                       |
| Uninstall          | `agup clean`: removes only files starting with `# agup: <slug>` sentinel; strips `.git/info/exclude` block.|
| Sync               | Always regenerate (idempotent).                                                                           |

## Reference files in this repo (the implementer must read)

- **`CODE_STANDARDS.md`** — coding standards + reviewer rubric. Enforced on every commit.
- **`.claude/standards/tests.md`** — test rules (TST-1..22 + golden rule).
- **`.claude/skills/tdd/SKILL.md`** — TDD workflow. Follow throughout implementation.
- **`.claude/agents/agup-implementer.md`** — persona for writing code + tests (TDD, one-phase-per-PR).
- **`.claude/agents/agup-reviewer.md`** — persona for self-review between phases (confidence ≥80, acceptance-coverage first).
- **`.claude/agents/agup-fixer.md`** — persona for addressing review comments.

## Working pattern

One agent, one session, all phases. No sub-agents. No worktrees. Agent wears each persona in turn:

1. Create branch `phase-N-<slug>`.
2. Implementer hat: TDD → commit → push → open PR.
3. Reviewer hat: self-review diff against `CODE_STANDARDS.md` + phase acceptance list.
4. Fixer hat: address findings.
5. Ask user to review + merge. Wait for merge before next phase.
6. Agents (`.claude/agents/`) used only for phases 2–4 logic complexity.

## External references

- **Bun CLI scaffold to mirror (toolchain files only):** `/Users/k1/Logbook/` → `package.json`, `tsconfig.json`, `lefthook.yml`, `.mise.toml`, `bunfig.toml`, `.oxlintrc.json`, `.prettierignore`.
- **Target team repo for overlay smoke:** `~/workspace/heyflow/monorepo`.
- **Canonical source (prerequisite, seeded separately):** `~/.config/agents/`.
- **Skillshare-owned skills (read-only from agup's POV):** `~/skills/`.

## Open questions (resolve at build time)

- Codex global config location: `~/.codex/` or `~/.config/codex/`? What filename does it read (`AGENTS.md`? `instructions.md`?).
- Gemini CLI global config location + filename.
- Settings JSON merging: deep-merge with array concat+dedupe; confirm shape with Claude's `permissions.allow`.
- `.git/info/exclude` survival across `git clean -fdx`? If not, add `agup re-exclude`.
- Hook propagation: if `~/.config/agents/.claude/hooks/*.sh` exists, symlink each into `~/.claude/hooks/` or rewrite `~/.claude/settings.json` to reference them directly?
