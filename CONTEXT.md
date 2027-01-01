# agup

Keeping AI coding agents configured from one canonical source: composing per-agent instruction files and materializing them where each agent expects to read them.

## Language

### Agents

**Agent**:
An AI coding-agent CLI that agup targets — Claude Code, Codex, or Antigravity. Each reads its instructions from a fixed path in its own native format.
_Avoid_: tool, provider, assistant, model

**Subagent**:
A synced, spawn-able role artifact an Agent loads to delegate work to a scoped sub-process. A source input like a Rule, not a target like an Agent — its canonical source dir is `base/subagents/`.
_Avoid_: sub-agent, agent (the CLI sense), role, worker

**Agent adapter**:
The per-agent descriptor: which source files to compose, where the composed file is written, where its symlink points, and how the agent's settings are synced. Supporting a new agent means adding one adapter.
_Avoid_: driver, plugin, backend

**Canonical source**:
The single tree agup reads from, the source of truth for everything agup delivers. agup only ever reads it — never writes back to it. Content that skillshare delivers has its own source.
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
The operation of bringing every agent in line with the canonical source: its composed file and symlink, its settings, and everything else agup delivers. Idempotent — when neither the source nor the agent's files changed, it writes nothing.
_Avoid_: install, apply, update, generate

### Settings

**Source setting**:
A setting in the canonical source.
_Avoid_: managed setting, owned setting

**Agent-only setting**:
A setting only in the agent's own file, whoever put it there. It stays, unless the source must match there.
_Avoid_: unmanaged setting, app setting, user setting

**Must-match setting**:
A setting that has to equal the source exactly, so anything extra is removed. Today `permissions` and `sandbox`. Named after the behaviour, not the subject: others can join them.
_Avoid_: limit, protected setting, owned setting

**Last sync**:
What agup wrote the last time it ran. Tells agup's own earlier writes from everyone else's.
_Avoid_: record, footprint, fingerprint, state

**Drift**:
A setting agup is responsible for was changed, added or removed since the last sync. Source settings and must-match settings can drift; any other agent-only setting cannot.
_Avoid_: outside change, conflict, tampering

## Agent permissions

How coding agents (Claude Code first, others later) are constrained and freed per project. The boundary does the deciding, not prompts.

### Language

**Sandbox Definition**:
The per-project statement of what an agent's world contains: writable scope, reachable hosts, injected credentials. The single unit of per-project configuration. Materialized as `.agents/sandbox.yaml` — project-local, never committed, write-denied to agents.
_Avoid_: level, tier, profile, permission set, room file

**Template**:
A starting point in the config-agents library (`templates/`), instantiated once per project via `agup create`: scaffolds `.agents/sandbox.yaml`; may carry write scope + key-slot templates plus rules/instructions/subagents and toolchain references.
_Avoid_: base block, shape, pack, preset

**Feature**:
A composable add-on in the library (`features/`), layered any number of times via `agup add`, at any directory: rules, instructions, subagents, toolchain references, detect rules. Never write scope, never key slots.
_Avoid_: overlay, block, pack

**Toolchain**:
A library fragment (`toolchains/`) naming the hosts and write paths one toolchain needs, bundled with the guard that makes them safe (e.g. pnpm `minimumReleaseAge`). The only place hosts are defined; templates/features reference toolchains by name — inline hosts are a validation error.
_Avoid_: annex, allowlist entry, host list

**Mode** (key slot):
Per key-slot choice of how its value exists in a session. `mask`: sandbox proxy injects the real value only toward the slot's pinned hosts; the process never holds it. `setup`: value exists only while booting services, stripped before the agent phase. `plain`: real env var, discouraged.
_Avoid_: treatment, secret mode

**Launch Manifest**:
The one API answer the launcher consumes at start: settings artifact path, key slots to resolve, services to ensure. sancla never parses sandbox files.

**Propose/Apply Split**:
In-room, agents may only read the library (`list`, `detect`, dry-run) and hand over the exact command; applying a sandbox change happens outside the walls. Enforced by the sandbox itself, not by policy.
_Avoid_: approval flow, permission request

**Invariant Core**:
The small global set of rules that hold in every project and every mode: secrets unreadable, guardrails untouchable, secret-bearing env scrubbed.
_Avoid_: deny list, boundary protections, never list

**Capability by Injection**:
An outside-world ability (push, external API) exists only because a scoped credential was deliberately placed in the sandbox. Absent credential = absent capability — not a prompt.
_Avoid_: ask rule, permission grant

**Locked Means Locked**:
In an autonomous run, an OS denial is final. The agent works around it or reports it; it never prompts, never escalates, never disables the sandbox.
_Avoid_: escalation, escape hatch, dangerouslyDisableSandbox

**Definition Feedback**:
A denial hitting legitimate work (e.g. commit hooks writing caches). Not a runtime question — homework: fix the project's Sandbox Definition once.
_Avoid_: undecidable action, permission request

**Autonomous Run**:
A session segment with nobody present to answer — loops, scheduled runs, handed-over implementation. The mode where Locked Means Locked applies.
_Avoid_: headless (that's one way to launch one), YOLO

**Interactive Session**:
You are present; the agent may ask, and the host's own judgment layer (e.g. Claude Code's classifier) may mediate. Needs almost no per-project config.

### Runtimes

The worlds a Sandbox Definition can be enforced in. Same definition, different walls. **Default is sandboxed** — Native Sandbox or Custom Container; Open World (no sandbox) is the rare exception, not a co-equal choice.

**Open World**:
A CLI agent with no sandbox; a human is present. Only the Invariant Core applies. NOT a default and not a designed case — the sandbox is always on; Open World is a rare, deliberate exception a human chooses, never how autonomous work runs.

**Native Sandbox**:
The CLI agent's built-in sandbox (Claude Code, Codex, Antigravity), fed by translating the Sandbox Definition into its config.

**Custom Container**:
Walls we build ourselves — Docker or a sandbox cloud — with the agent inside via SDK/API. The strongest enforcement; works for any model.

**Translator**:
The per-runtime/per-agent piece that turns a Sandbox Definition into native config. Adding an agent means adding a Translator, never touching definitions.
_Avoid_: adapter, emitter

### Open

- **Translator** and **Agent adapter** name the same thing: the per-agent piece that turns canonical source into native config. Translator's entry avoids "adapter"; agup's code and ADR 0002 use Agent adapter. Pick one.
