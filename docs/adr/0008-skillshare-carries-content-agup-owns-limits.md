# ADR 0008 — skillshare carries content, agup owns the limits

## Status
Accepted. Supersedes F10 in `../decisions.md`.

## Context
agup delivers instructions, subagents, hooks and settings; skillshare delivered only skills (F10). skillshare can now deliver instructions, subagents, hooks and MCP servers too, but leaves permissions and sandbox to each Agent. Keeping both tools on the same content means maintaining the same work twice.

They also collide. Claude Code keeps hooks, permissions and sandbox in one file, `~/.claude/settings.json`, and agup replaces that whole file. In a test, `agup sync` removed a hook skillshare had written, and `skillshare sync --all` then synchronized nothing.

## Decision
skillshare delivers content: instructions, skills, subagents, hook registrations and MCP servers. agup delivers the limits (permissions, sandbox) and the other Agent settings, and provides the one command that runs both.

No part is delivered by both. In Claude's settings file, skillshare owns the `hooks` key and agup owns the rest.

## Alternatives considered
- **agup keeps hooks in Claude's settings.** Hooks would have two owners: agup for Claude, skillshare for the other Agents.
- **skillshare delivers the settings files too, as extras.** An extra handles only whole files. That breaks skillshare's own hooks in the same file, and would remove state that Codex and Antigravity save in theirs.

## Consequences
- agup stops delivering instructions, subagents and hook registrations once each has moved to skillshare.
- agup depends on skillshare. Without it, a machine gets permissions and sandbox but no content.
- Hooks added by hand to Claude's settings are no longer removed by agup.
- ADR 0005's `agup add` features also deliver instructions, rules and subagents per project. That overlap needs its own decision.
