# agup

Materialize tool-specific AI-agent-instruction files in each repo, sourced from a canonical tree at `~/.config/agents/`.

Bun + TypeScript CLI. v1 targets Claude Code; Codex and Gemini follow.

## Quick start (fresh machine)

```sh
# 1. Clone and build
git clone https://github.com/snhasani/agup
cd agup
bun install
bun run build
ln -s $(pwd)/bin/agup ~/.local/bin/agup

# 2. Point to your canonical agents tree
export AGENTS_HOME=~/.config/agents   # or pass --home each time

# 3. Sync global tool config
agup sync

# 4. Add local overlay to any repo
cd ~/workspace/my-project
agup overlay
```

## Commands

### `agup sync`

Sync canonical source (`$AGENTS_HOME`) into global tool configs (`~/.claude/`, `~/.codex/`, etc.).

```sh
agup sync                        # apply
agup sync --dry-run              # preview actions
agup sync --force                # overwrite existing files even without sentinel
agup sync --home /custom/path    # use a different canonical source
agup sync --tool claude          # limit to one tool (default: claude)
```

What it writes:
- `~/.claude/CLAUDE.md` — imports canonical overrides, sentinel `# agup: global`
- `~/.claude/rules/*.md` — symlinks to `$AGENTS_HOME/rules/`
- `~/.claude/hooks/*` — symlinks to `$AGENTS_HOME/hooks/`
- `~/.claude/settings.json` — merged with `$AGENTS_HOME/settings/claude.json`

Backups of any pre-existing files are saved to `~/.local/state/agup/backups/<timestamp>/`.

### `agup overlay`

Drop a per-project local overlay into the current repo (or `--repo <path>`).

```sh
agup overlay                     # apply in cwd
agup overlay --dry-run           # preview
agup overlay --repo /abs/path    # target a specific repo
agup overlay --home /custom/path
```

What it writes (never tracked by git — added to `.git/info/exclude`):
- `CLAUDE.local.md` — imports canonical + per-project overrides, sentinel `# agup: <slug>`
- `.claude/settings.local.json` — merged settings, sentinel `"//"` key

### `agup clean`

Remove everything agup placed. Only touches files carrying the agup sentinel.

```sh
agup clean                       # remove overlay files from cwd
agup clean --repo /abs/path      # target a specific repo
agup clean --global              # reverse agup sync
agup clean --dry-run             # preview
agup clean --force               # remove even without sentinel (prompts for confirmation)
```

After `clean --global`, files with backups are restored from `~/.local/state/agup/backups/`.

## Paths

| Path | Purpose |
|------|---------|
| `$AGENTS_HOME` / `~/.config/agents/` | Canonical source (chezmoi-managed) |
| `~/.local/state/agup/managed-files.json` | Manifest of all agup-written files |
| `~/.local/state/agup/backups/<ts>/` | Pre-sync backups |
| `~/.local/bin/agup` | Installed binary |

## chezmoi bootstrap

`~/.config/agents/` is version-controlled by chezmoi and syncs across machines.

```sh
# New machine bootstrap
chezmoi init <your-dotfiles-repo>
chezmoi apply
agup sync
```

Per-project files with absolute paths use chezmoi templates:

```
# ~/.config/agents/projects/<slug>/settings/claude.json.tmpl
{ "workspaceRoot": "{{ .chezmoi.homeDir }}/workspace/my-project" }
```

## Development

```sh
bun install
bun run check      # format + lint + typecheck + test
bun run build      # compile to bin/agup
```
