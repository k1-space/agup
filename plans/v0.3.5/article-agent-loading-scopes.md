# How three agent CLIs load subagents and rules — and why one canonical source still needs per-tool, per-scope delivery

*Claude Code 2.1.202 · Codex CLI 0.142.5 · Gemini CLI 0.46.0. Every claim below is traced
to the installed binary and cross-checked against official docs.*

If you maintain one canonical set of agent configuration and expect it to "just show up" in
every tool, the first thing to get straight is that there is no single knob. There are two
independent axes, and each cell behaves differently. Confusing them is what makes people ask
"do I really need a local-sync mode?" — so let us settle it.

## Two axes, four cells

The two axes are **scope** (global/user vs local/project) and **surface** (rules/instructions
vs subagents).

|            | Rules / instructions | Subagents |
|------------|----------------------|-----------|
| **Global** (every session) | `~/.claude/CLAUDE.md` · `~/.codex/AGENTS.md` · `~/.gemini/GEMINI.md` | `~/.claude/agents/` · `~/.codex/agents/*.toml` · `~/.gemini/agents/*.md` |
| **Local** (one project) | `.claude/rules/`(+`CLAUDE.md`) · project `AGENTS.md` · project `GEMINI.md` | `.claude/agents/` · `<proj>/.gemini/agents/` · *(Codex: none)* |

Every cell is a real, separate loader. The rest of this article is what actually happens
inside them.

## Rules are injected; subagents are merely offered

The single most useful distinction: **rules are auto-injected into context; subagents are
not.**

A rule file is read and its text is placed into the model's context for the session — globally
from the user-level file, and additionally from project files when your working directory sits
inside that project. That is why rules "just work": they are always-on background instruction.

A subagent is different. All three tools **discover** subagent definitions and make them
**available to spawn** — Claude through its Task tool and `@`-mention, Gemini through a delegate
tool that runs the subagent in a *separate context loop*, Codex through its subagent threads.
The definition is not injected into your main context. So when you say "I keep four general
agents around for most sessions," what you actually have is four agents that are *invocable*
everywhere — not four system prompts stuffed into every turn. That distinction is not
pedantry: four injected agent prompts would burn your context budget on every single request.

## Where each tool looks

**Claude Code** scans `~/.claude/agents/` (all projects) and `.claude/agents/` (this project).
Project discovery walks up from the current directory to the repository root, so every
`.claude/agents/` on the way is scanned, recursively into subfolders; since v2.1.178, when two
nested directories define the same name, the one closest to your working directory wins. The
full precedence order, highest to lowest: managed settings, the `--agents` flag, project
agents, user agents, then plugin agents.

**Gemini CLI** loads `~/.gemini/agents/*.md` and `<project>/.gemini/agents/*.md`. Both scopes
are genuinely enumerated in the code — the loader joins an `agents` subdirectory onto a
`.gemini` directory resolved from either the home directory or the workspace directory. Each
agent is a markdown file with strict YAML frontmatter (unknown keys reject the whole agent).

**Codex CLI** loads personal subagents from `~/.codex/agents/*.toml`. Project-scoped
subagents do **not** work: a `.codex/agents/` directory inside a repository resolves to
`NO_SUCH_AGENT`. This was confirmed with a live model turn, not just a code read. So for
project-scoped delivery, Codex is out — Claude and Gemini only.

## The `.agents/` red herring

While tracing Gemini, a `.agents` directory constant (`~/.agents/`, `<project>/.agents/`)
looks at first like the subagent home. It is not. That directory is the **cross-tool
convention for skills and plugins**: Gemini feeds `~/.agents/skills` and its plugin
marketplace from it, and Codex uses the identical `~/.agents/plugins/marketplace.json` and
`<repo-root>/.agents/plugins/marketplace.json`. Subagents live in the tool-specific dirs
(`.claude/agents/`, `.codex/agents/`, `.gemini/agents/`), never in `.agents/`.

The practical consequence: **you cannot write a subagent once into a shared `.agents/`
directory and have all three tools pick it up.** Each tool needs its definition materialized
into its own directory, in its own format (Claude markdown, Codex TOML, Gemini strict
markdown). Any tool that syncs one canonical source has to compose per adapter — there is no
shared shortcut. (The `.agents/` skills-and-plugins convention is a separate, emerging story
worth watching, but it is not subagents.)

## Why a project-scoped delivery mode is still necessary

Here is the question that keeps coming up: if every tool already auto-loads a global rules
file, why keep a per-project sync at all?

Because **none of the three tools has path or glob scoping.** You cannot put a rule in the
global file and say "apply this only when the working directory matches X." Frontmatter meant
to do that (`globs:` / `applyTo:`) is inert. A global rule is global, full stop — it applies in
every project.

That leaves exactly two options for any given rule:

- If it should apply **everywhere**, put it in the user-level file once. Done.
- If it should apply **only in one project**, it has to be physically delivered into that
  project's carrier — `.claude/rules/`, project `AGENTS.md`, project `GEMINI.md` — because the
  global file cannot be conditionally scoped.

Global and local therefore cover **disjoint** needs. A project-scoped sync mode is not
redundant with the global sync; it is the only mechanism that can deliver project-specific
configuration at all. The same reasoning applies to subagents: general-purpose agents belong
in the global directories; project-only agents must be delivered locally (Claude and Gemini;
Codex has no project scope to deliver into).

## Takeaways

- Rules inject; subagents offer. Do not model them the same way.
- Project-scoped subagent discovery works on Claude and Gemini, not Codex.
- `.agents/` is skills-and-plugins, cross-tool — not a shared subagent directory.
- No tool scopes rules by path, so project-specific configuration must be delivered
  per-project. That is the entire justification for a local sync mode, and it is a sound one.
