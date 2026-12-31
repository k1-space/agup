# agup

Keep AI agents in sync from a single canonical source. `agup sync` composes one canonical instruction tree (`~/.config/agents/`) into each agent's native config — Claude Code, Codex, Gemini CLI, and Antigravity — so editing one file updates every agent.

Bun + TypeScript CLI.

## How it works

`agup sync` runs a **compose → cache → symlink** pipeline per agent for instructions and rules, then delivers four more managed surfaces to each tool's native global config: shared hooks, a settings/config file (hooks + permissions), global subagents, and standalone policy files where supported.

1. Reads `base/instructions.md` + `<agent>/instructions.md`, and the rule files under `base/rules/` + `<agent>/rules/`.
2. Composes them into one self-contained file, tagged with the sentinel `<!-- agup:composed -->`.
3. Writes it to the cache at `~/.cache/agup/.out/<agent>/`.
4. Ensures a symlink at the agent's real config path pointing into the cache.

Composed files are regenerable cache; the symlinks are stable. Re-running sync updates what each agent reads immediately, and reports truthful `N changed / N skipped` counts.

## Quick start

```sh
# 1. Clone and build
git clone https://github.com/k1-space/agup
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
agup sync                      # sync all agents (claude, codex, gemini, antigravity)
agup sync --agent claude       # limit to one agent
agup sync --dry-run            # preview actions, write nothing
agup sync --force              # replace files not managed by agup
agup sync --home /custom/path  # override $AGENTS_HOME
agup sync --out /custom/out    # override $AGUP_OUT and redirect writes
agup sync -v                   # show sources, targets, unchanged files, roots
agup sync -vv                  # show the full read/symlink/manifest trace
agup sync -q                   # print only warnings and errors
```

What it writes:

| Agent | Composed cache file | Symlink | Settings/config target | Global subagents dir |
|------|---------------------|---------|-------------------------------|-----------------------|
| claude | `~/.cache/agup/.out/claude/CLAUDE.md` | `~/.claude/CLAUDE.md` | `~/.claude/settings.json` (hooks + permissions) | `~/.claude/agents/*.md` |
| codex | `~/.cache/agup/.out/codex/AGENTS.md` | `~/.codex/AGENTS.md` | `~/.codex/config.toml` (hooks + permissions) | `~/.codex/agents/*.toml` |
| gemini | `~/.cache/agup/.out/gemini/GEMINI.md` | `~/.gemini/GEMINI.md` | `~/.gemini/settings.json` (hooks) | `~/.gemini/agents/*.md` |
| antigravity | `~/.cache/agup/.out/antigravity/AGENTS.md` | `~/.gemini/AGENTS.md` | `~/.gemini/antigravity-cli/settings.json` (hooks) | `~/.gemini/config/agents/*/agent.md` |

Settings/config delivery runs for every agent whose canonical source file exists, and is written directly, never symlinked (each tool writes to its own settings file at runtime).

Claude's and Gemini's `settings.json` are **fully owned**: the target is replaced from the canonical source, never merged, so deletions and moves converge (target ≡ source). Keep personal, unmanaged settings in the tool's own local file (`~/.claude/settings.local.json`), which the tool merges at runtime and agup never touches. A pre-existing `settings.json` that agup did not write is not clobbered — it is skipped with a warning unless `--force`.

Owned settings may use `$HOME` and `$XDG_CACHE_HOME` (or `${…}`) in any string value; agup writes in the real paths for the machine, so one canonical source works everywhere (e.g. `"GOPATH": "$XDG_CACHE_HOME/agents/go"`). `$XDG_CACHE_HOME` falls back to `$HOME/.cache` when unset, empty or relative, and to `<out>/.cache` under `--out`. Other variables such as `$TMPDIR` pass through for the tool to resolve at runtime (ADR 0007).

Codex's `config.toml` is edited surgically instead — the target is never re-serialized, so comments, key order, and unmanaged content stay byte-identical; managed scalar keys are replaced or appended in place, and `[[hooks.<Event>]]` blocks are appended as whole units.

Antigravity's `settings.json` is merged surgically, preserving unmanaged keys. Its global policy is written separately to `~/.gemini/policies/agup-antigravity.toml` so it does not overwrite Gemini's policy file.

Subagents defined under `base/subagents/` are validated once, then materialized into each tool's global subagent directory. Each adapter maps the shared name, description, instructions, and supported metadata into the tool's native schema; unsupported fields produce warnings. Removed source subagents are removed from agup-managed targets.

Use target-scoped metadata when a setting differs by client:

```yaml
claude:
  effort: high
  model: inherit
codex:
  effort: high
  model: gpt-5.6-luna
gemini:
  model: gemini-3-flash-preview
```

Flat `effort` and `model` fields remain supported for compatibility, but target-scoped fields avoid warnings for metadata a client does not understand.

Gemini's permissions are delivered separately from its settings file: the canonical `gemini/policies/agup.toml` is written verbatim to `~/.gemini/policies/agup.toml`, since Gemini's policy engine combines every file it finds in that directory rather than reading one merged settings key. Antigravity uses its own policy file in the same directory.

Every written path is recorded in the manifest at `~/.local/state/agup/managed-files.json`.

Hooks under `base/hooks/` are copied, including their executable mode, into each agent's native global hook directory (`~/.claude/hooks/`, `~/.codex/hooks/`, and `~/.gemini/hooks/`). The hook command in each tool's settings remains native to that tool; the shared file is only the implementation.

The Gemini RTK hook emits only rewritten input; `gemini/policies/agup.toml` allows the resulting `rtk` command prefix. Other shell commands retain Gemini's normal approval flow.

## Rules: loading & filtering

- **Loading strategy is per agent.** Claude references rules as absolute `@/path` imports (`reference`); Codex, Gemini, and Antigravity inline rule content into the composed file (`inline`), since they have no import mechanism.
- **Agent filtering.** A rule file's YAML frontmatter may list `agents:`. A rule with no `agents` goes to every agent; otherwise only to the listed ones. The legacy `providers:` key is a deprecated alias, still honored when `agents:` is absent.

## Canonical source layout

```
$AGENTS_HOME/
  base/
    instructions.md      # shared across all agents
    rules/               # shared rules
    hooks/               # shared executable hooks
    subagents/           # shared spawn-able subagent definitions
  claude/
    instructions.md      # claude-specific additions
    rules/
    settings.json        # owns ~/.claude/settings.json (replaced from source; hooks + permissions)
  codex/
    instructions.md
    rules/
    config.toml          # merged into ~/.codex/config.toml (hooks + permissions)
  gemini/
    instructions.md
    rules/
    settings.json        # owns ~/.gemini/settings.json (replaced from source; hooks)
    policies/
      agup.toml          # written verbatim to ~/.gemini/policies/agup.toml (permissions)
  antigravity/
    instructions.md
    rules/
    settings.json        # merged into ~/.gemini/antigravity-cli/settings.json
    policies/
      agup.toml          # written verbatim to ~/.gemini/policies/agup-antigravity.toml
```

## Paths

| Path | Purpose |
|------|---------|
| `$AGENTS_HOME` / `~/.config/agents/` | Canonical source |
| `$AGUP_OUT` | Optional write-target root, overridden by `--out` |
| `~/.cache/agup/.out/<agent>/` | Composed output (regenerable cache) |
| `~/.local/state/agup/managed-files.json` | Manifest of agup-written files |
| `~/.local/bin/agup` | Installed binary |

## Development

```sh
bun install
bun run check      # format + lint + typecheck + test
bun run build      # compile to bin/agup
```
