# agup

Keeping AI coding agents configured from one canonical source: composing per-agent instruction files and materializing them where each agent expects to read them.

## Language

### Agents

**Agent**:
An AI coding-agent CLI that agup targets — Claude Code, Codex, or Gemini. Each reads its instructions from a fixed path in its own native format.
_Avoid_: tool, provider, assistant, model

**Subagent**:
A synced, spawn-able role artifact an Agent loads to delegate work to a scoped sub-process. A source input like a Rule, not a target like an Agent — its canonical source dir is `base/subagents/`.
_Avoid_: sub-agent, agent (the CLI sense), role, worker

**Agent adapter**:
The per-agent descriptor: which source files to compose, where the composed file is written, and where its symlink points. Supporting a new agent means adding one adapter.
_Avoid_: driver, plugin, backend

**Canonical source**:
The single tree agup reads from, the source of truth for every agent's configuration. agup only ever reads it — never writes back to it.
_Avoid_: dotfiles, config root

### Source inputs

**Base instructions**:
The instruction content shared by every agent. Never named `AGENTS.md` at the source — that name belongs to Codex's output file.
_Avoid_: global instructions, shared config

**Extension instructions**:
Per-agent instruction content layered on top of the base for a single agent.
_Avoid_: overrides, agent config, additions

**Rule**:
A topic-scoped instruction file (e.g. git, testing). The source file is the canonical artifact; it may carry metadata scoping it to certain file globs or restricting it to certain agents. How it appears in output is the adapter's choice, not the rule's.
_Avoid_: policy, guideline, standard

**Loading strategy**:
How an agent takes in rules from its composed file: as a live path reference the agent resolves itself, or inlined directly into the file. Chosen per agent by its adapter.
_Avoid_: mode, rule format

### Composition

**Composed file**:
The single self-contained file agup produces for one agent by combining base instructions, that agent's extension, and its rules. Regenerable cache — never edited by hand, never the source of truth.
_Avoid_: build, bundle, output, generated config

**Annotation**:
An invisible HTML-comment marker agup embeds in files it writes, carrying metadata for tools rather than humans — file ownership, source provenance, and fences around inlined rule blocks. Zero token cost to an agent reading the file.
_Avoid_: sentinel, marker, header, comment

**Sync**:
The operation of (re)composing every agent's file from the canonical source and ensuring each agent's symlink points at it. Idempotent — an unchanged source produces no writes.
_Avoid_: install, apply, update, generate
