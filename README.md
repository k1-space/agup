# agup

Keep AI agents in sync from a single canonical source. `agup sync` composes one canonical instruction tree (`~/.config/agents/`) into each agent's native config — Claude Code, Codex, and Antigravity — so editing one file updates every agent.

Bun + TypeScript CLI.

## How it works

`agup sync` runs a **compose → cache → symlink** pipeline per agent for instructions and rules, then delivers three more managed surfaces to each agent's native global config: shared hooks, a settings/config file (hooks + permissions), and global subagents.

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
agup sync                      # sync all agents (claude, codex, antigravity)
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
| antigravity | `~/.cache/agup/.out/antigravity/AGENTS.md` | `~/.gemini/AGENTS.md` | `~/.gemini/antigravity-cli/settings.json` (permissions) | `~/.gemini/config/agents/*/agent.md` |

Settings/config delivery runs for every agent whose canonical source file exists, and is written directly, never symlinked (each agent writes to its own settings file at runtime).

Claude Code, Codex, and Antigravity save to their own settings files too, so agup compares the **source settings**, the settings in the agent's file, and the **last sync**: what agup wrote the last time it ran, remembered as hashes, never as values. A source setting that changed in the agent's file since then has **drifted**. A setting that only the agent's file has is an **agent-only setting**. **Must-match settings** always equal the source, so nothing extra stays in them:

| Agent | Must-match settings |
|---|---|
| claude | `permissions`, `sandbox` |
| codex | `sandbox_mode`, `approval_policy`, `sandbox_workspace_write`, `approvals_reviewer`, `default_permissions`, `permissions`, `features.network_proxy` |
| antigravity | `permissions`, `enableTerminalSandbox`, `toolPermission`, `agentMode`, `allowNonWorkspaceAccess`, `sandboxProxy` |

What a sync does with each setting:

| Since the last sync | Must-match setting | Any other setting |
|---|---|---|
| Nothing differs from the source | Left as it is | Left as it is |
| Changed or added in the source | Written | Written |
| Changed in the agent's file | Restored, with a warning | Restored, with a warning |
| Removed from the agent's file | Restored, with a warning | Restored, with a warning |
| Dropped from the source | Removed | Removed |
| Dropped from the source, and changed in the agent's file | Removed, with a warning | Kept, with a warning |
| Agent-only, e.g. saved by Claude's `/effort`, or Antigravity's `trustedWorkspaces` | Removed, with a warning | Kept, and mentioned the first time |

Without a last sync, as on the first run after an upgrade, every source setting that differs counts as drift. Values under `env` (including nested `mcp_servers.*.env`), `http_headers`, `experimental_bearer_token`, `otel.<exporter>.*.headers`, `shell_environment_policy.set`, and `sandboxProxy` — as well as parent tables containing them — are never printed, only their names. Warnings do not fail the sync. A settings file that is not valid JSON or TOML is left alone and reported as an error.

A Claude `settings.json` that agup never wrote is skipped with a warning; `--force` adopts it under the same rules. Antigravity's needs no `--force`: skipping it would leave a machine where Antigravity ran first without permissions or a sandbox.

Leave settings equal to Antigravity's own default out of its source. Antigravity removes them from its file at startup, so every sync would restore them with a warning.

Claude's and Antigravity's canonical settings may use `$HOME` and `$XDG_CACHE_HOME` (or `${…}`) in any string value; agup writes in the real paths for the machine, so one canonical source works everywhere (e.g. `"GOPATH": "$XDG_CACHE_HOME/agents/go"`). `$XDG_CACHE_HOME` falls back to `$HOME/.cache` when unset, empty or relative, and to `<out>/.cache` under `--out`. Other variables such as `$TMPDIR` pass through for the agent to resolve at runtime (ADR 0007, ADR 0010).

Codex's `config.toml` is edited surgically under the same drift rules — the target is never re-serialized, so comments, key order, and untouched lines stay byte-identical; quoted keys and dotted paths are supported; agent-only settings are kept silently; `[[hooks.<Event>]]` blocks remain marker-managed as whole units; and invalid TOML or undeliverable source constructs fail without changing the file (ADR 0011).

Subagents defined under `base/subagents/` are validated once, then materialized into each agent's global subagent directory. Each adapter maps the shared name, description, instructions, and supported metadata into the agent's native schema; unsupported fields produce warnings. Removed source subagents are removed from agup-managed targets.

Use target-scoped metadata when a setting differs by client:

```yaml
claude:
  effort: high
  model: inherit
codex:
  effort: high
  model: gpt-5.6-luna
antigravity:
  model: gemini-3.7-flash
```

Flat `effort` and `model` fields remain supported for compatibility, but target-scoped fields avoid warnings for metadata a client does not understand.

Every written path is recorded in the manifest at `~/.local/state/agup/managed-files.json`.

Hooks under `base/hooks/` are copied, including their executable mode, into each agent's native global hook directory (`~/.claude/hooks/`, `~/.codex/hooks/`, and `~/.gemini/antigravity-cli/hooks/`). The hook command stays native to each agent; the shared file is only the implementation. Claude and Codex read that command from their settings. Antigravity reads it from `~/.gemini/config/hooks.json` or a plugin, which agup does not write.

## Rules: loading & filtering

- **Loading strategy is per agent.** Claude references rules as absolute `@/path` imports (`reference`); Codex and Antigravity inline rule content into the composed file (`inline`), since they have no import mechanism.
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
    settings.json        # delivered into ~/.claude/settings.json (hooks + permissions)
  codex/
    instructions.md
    rules/
    config.toml          # merged into ~/.codex/config.toml (hooks + permissions)
  antigravity/
    instructions.md
    rules/
    settings.json        # delivered into ~/.gemini/antigravity-cli/settings.json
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
