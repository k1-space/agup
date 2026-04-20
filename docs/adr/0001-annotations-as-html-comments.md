# ADR 0001 — Annotations as HTML comments, not markdown headings

## Status
Accepted

## Context
agup embeds ownership markers in files it manages. v0.1–v0.2 used `# agup: composed` — a visible markdown H1 heading. These files are read by AI agents (Claude Code, Codex, Gemini) on every invocation. Headings are parsed as content and consume tokens.

## Decision
All agup annotations use HTML comments: `<!-- agup:composed -->`, `<!-- agup:provenance /path -->`, `<!-- agup:block-begin name -->`. HTML comments are invisible in rendered output and cost zero tokens to AI agents reading the file.

The old `# agup: composed` sentinel is deprecated. Migration: agup sync rewrites owned files on next run, replacing the heading with the HTML comment.

## Consequences
- Sentinel detection code must match `<!-- agup:composed -->` not `# agup: composed`
- Existing managed files need one sync run to migrate
- Composed files have no visible agup marker in rendered preview — intentional
- Provenance and block fences follow the same pattern — consistent
