# ADR 0008: skillshare carries content, agup owns the limits

## Status
Accepted

Supersedes F10 in `../decisions.md`, which gives skillshare skills only.

## Context
The goal is to change the setup in one place, run one command, and have it on every Agent. Today two programs deliver it: agup (instructions, subagents, hooks, settings) and skillshare (skills).

skillshare can now carry instructions, skills, subagents, hooks and MCP servers. It leaves permissions and sandbox to each Agent. Keeping both programs on the same content means maintaining the same work twice.

Hooks are where they collide. Claude Code keeps hooks, permissions and sandbox in one file, `~/.claude/settings.json`. agup replaces that file from its source; skillshare edits only its own hook entries. Tested together in a throwaway home (the clash on skillshare v0.38.10, the split below also on v0.39.0):

- `agup sync` removed the hook skillshare had written.
- `skillshare sync --all` then reported a conflict and synchronized nothing, skills included.

The Agents also write to their own settings files. Claude Code saves the effort level there, and Codex saves each trusted project. agup compares only the source with the live file, so it cannot tell who made a change. It deletes what Claude Code adds and overwrites outside edits on every Agent, both without a warning.

## Decision

**Which Agents**

1. Gemini CLI is deprecated. Its support is removed from agup first, before anything else in this ADR is built, and skillshare does not get it as a target. Antigravity stays, although its files live under `~/.gemini`.
2. The rest of this ADR covers Claude Code, Codex and Antigravity.
3. fx, OpenCode and Pi are added later, in both agup and skillshare.

**Who carries what**

| Part | Owner |
|---|---|
| Instructions, skills, subagents, hook registrations, MCP servers | skillshare |
| Permissions, sandbox and the remaining Agent settings | agup |
| The one command that runs both | agup |

agup does not rebuild what skillshare does, calls it only through its CLI, and expects a pinned version.

Each kind of content moves separately. Until it has moved, agup keeps delivering it. No kind is ever delivered by both.

**Claude's settings file is split by key, from the moment hooks move to skillshare**

- skillshare owns the top-level `hooks` key. agup never changes it.
- agup manages every other key that is in the canonical source, and all of `permissions` and `sandbox`.
- If the canonical source still contains `hooks`, agup does not write them and warns.
- agup accepts an existing file whose only key is `hooks`. Any other file it did not write still needs `--force`.
- The one command writes agup's settings before it runs skillshare.

This split covers Claude only.

**Changes made outside agup, on every Agent**

After each sync agup records a fingerprint of every setting it wrote. The next sync compares three things: the source, the live file and that record.

| Since the last sync | agup does |
|---|---|
| Only the source changed | Writes it, no warning |
| A setting agup does not manage was added or changed | Keeps it, and mentions a new one once |
| A managed setting was changed in the live file | Restores the source value and warns with the old and new value |
| Anything in the limits (permissions, sandbox) was added or changed | Restores the source and warns with the old and new value |
| A setting was dropped from the source | Removes it if the live value is still the one agup wrote. Otherwise keeps and reports it, except in the limits, where it is removed |

- A warning does not stop the sync.
- `--dry-run` shows the same list, and reports a file as changed only if it would change.
- With no record yet, a managed setting that differs from the source is treated as changed outside agup.
- Warnings about environment variables show the name, not the value, because the value may be a secret.
- Each Agent adapter names the keys that count as limits. For Claude they are `permissions` and `sandbox`.
- This covers settings files only. Issue #112 covers the other files agup writes; there an outside edit is skipped, not restored.

## Alternatives considered

- **agup merges only the keys it wrote, as for Antigravity, with no special case for the limits.** Rejected: a permission or sandbox exception added by hand would stay in the file unnoticed.
- **agup replaces everything except `hooks`.** Rejected: it deletes settings Claude Code saves itself.
- **Stop the sync on an outside change, as skillshare does for its hooks.** Rejected: one setting saved by an Agent would block everything else.
- **agup keeps the whole file, hooks included.** Rejected: hooks would have two carriers, one for Claude and one for the other Agents.
- **Settings files as skillshare extras.** Rejected: an extra links or copies a whole file.
  - Combined with skillshare's own hooks it fails (v0.38.10). In copy mode the second sync removed the hook and the third synchronized nothing. In link mode skillshare refused to write the hook.
  - With the hooks kept inside the copied file it works for Claude. It does not replace `$HOME` or `$XDG_CACHE_HOME`, which Claude's settings use (ADR 0007).
  - It does not fit Codex or Antigravity. Their live files also hold state the Agents write themselves, such as trusted projects, which a whole-file copy would remove. agup would still be needed there.

## Consequences

- Permissions and sandbox still match the canonical source after every sync, and a change to them is now visible.
- Hooks added to the file by hand are no longer removed by agup.
- Settings an Agent saves itself survive a sync. Seen with Claude Code's `modelSettings`, which holds the effort level per model.
- Claude's settings move from replacing the whole file to this comparison. ADR 0007's path replacement still applies.
- Gemini's removal is a breaking change: agup stops writing its instructions, settings, hooks, subagents and policy. What happens to files already written is decided in that change.
- Settings of an Agent outside its limits can drift from the canonical source. agup reports this but does not undo it.
- Without skillshare, a new machine gets permissions and sandbox but no hooks.
- Existing hooks must be imported into skillshare before they leave the canonical source. `skillshare hooks import` takes them over in place.
- Hook scripts are separate from hook registrations. agup keeps copying `base/hooks` until that move is decided; the status line script lives there too.
- ADR 0005's sandbox delivery is unaffected. Its `agup add` features also deliver instructions, rules and subagents per project, which overlaps with skillshare. That part needs its own decision before it is built.
- The canonical source is the source for what agup delivers, no longer for everything an Agent gets. `CONTEXT.md` is updated to say so.

## Not verified

- Hooks firing in Claude Code after skillshare writes them.
- The comparison rules. They are decided here but not built.
- Which keys count as limits for Codex and Antigravity. Settle this before building the comparison for them.
- Codex, which already warns that it loads hooks from both `config.toml` and `hooks.json`.
