# agup

Keep AI agents in sync from a single canonical source. `agup sync` composes one canonical instruction tree (`~/.config/agents/`) into each agent's native config — Claude Code, Codex, and Gemini — so editing one file updates every agent.

Bun + TypeScript CLI.

## How it works

`agup sync` runs a **compose → cache → symlink** pipeline per agent:

1. Reads `base/instructions.md` + `<agent>/instructions.md`, and the rule files under `base/rules/` + `<agent>/rules/`.
2. Composes them into one self-contained file, tagged with the sentinel `<!-- agup:composed -->`.
3. Writes it to the cache at `~/.cache/agup/.out/<agent>/`.
4. Ensures a symlink at the agent's real config path pointing into the cache.

Composed files are regenerable cache; the symlinks are stable. Re-running sync updates what each agent reads immediately, and reports truthful `N changed / N skipped` counts.

## Quick start

```sh
# 1. Clone and build
git clone https://github.com/snhasani/agup
cd agup
bun install
bun run build
ln -s $(pwd)/bin/agup ~/.local/bin/agup

# 2. Point to your canonical agents tree
export AGENTS_HOME=~/.config/agents   # or pass --home each time

# 3. Sync all agent configs
agup sync
```

## Commands

### `agup sync`

Compose `$AGENTS_HOME` into each agent's global config.

```sh
agup sync                      # sync all agents (claude, codex, gemini)
agup sync --agent claude       # limit to one agent
agup sync --dry-run            # preview actions, write nothing
agup sync --force              # replace a symlink that points elsewhere
agup sync --home /custom/path  # override $AGENTS_HOME
```

What it writes:

| Agent | Composed cache file | Symlink |
|------|---------------------|---------|
| claude | `~/.cache/agup/.out/claude/CLAUDE.md` | `~/.claude/CLAUDE.md` |
| codex | `~/.cache/agup/.out/codex/AGENTS.md` | `~/.codex/AGENTS.md` |
| gemini | `~/.cache/agup/.out/gemini/GEMINI.md` | `~/.gemini/GEMINI.md` |

For Claude only, `~/.claude/settings.json` is deep-merged from `claude/settings.json` — written directly, never symlinked (Claude Code writes to it at runtime).

Every written path is recorded in the manifest at `~/.local/state/agup/managed-files.json`.

### `agup sync --local`

Copy rule files into the current project's `.claude/rules/` (git-excluded) instead of syncing global config.

```sh
agup sync --local                       # into ./.claude/rules/
agup sync --local --project /abs/path   # target a specific repo
```

## Rules: loading & filtering

- **Loading strategy is per agent.** Claude references rules as absolute `@/path` imports (`reference`); Codex and Gemini inline rule content into the composed file (`inline`), since they have no import mechanism.
- **Agent filtering.** A rule file's YAML frontmatter may list `agents:`. A rule with no `agents` goes to every agent; otherwise only to the listed ones. The legacy `providers:` key is a deprecated alias, still honored when `agents:` is absent.

## Canonical source layout

```
$AGENTS_HOME/
  base/
    instructions.md      # shared across all agents
    rules/               # shared rules
    subagents/           # shared spawn-able subagent definitions
  claude/
    instructions.md      # claude-specific additions
    rules/
    settings.json
  codex/
    instructions.md
    rules/
  gemini/
    instructions.md
    rules/
```

## Paths

| Path | Purpose |
|------|---------|
| `$AGENTS_HOME` / `~/.config/agents/` | Canonical source |
| `~/.cache/agup/.out/<agent>/` | Composed output (regenerable cache) |
| `~/.local/state/agup/managed-files.json` | Manifest of agup-written files |
| `~/.local/bin/agup` | Installed binary |

## Development

```sh
bun install
bun run check      # format + lint + typecheck + test
bun run build      # compile to bin/agup
```
