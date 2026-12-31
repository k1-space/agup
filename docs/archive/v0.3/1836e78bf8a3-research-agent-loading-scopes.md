---
session: 310384e7-a206-4a28-a642-1836e78bf8a3
skill: research
timestamp: 2026-07-07
sources: installed CLIs (source/strings trace) + Claude Code docs + Gemini CLI docs/GitHub
cli-versions: Claude Code 2.1.202 · codex-cli 0.142.5 · gemini-cli 0.46.0
---

# Research — agent-surface loading & scopes (Claude / Codex / Gemini)

Closes the FR15 / slice-#8 project-subagent-discovery gap for the agup v0.3 epic.
Method: authoritative **installed-binary source trace** (Claude/Codex Mach-O `strings`,
Gemini JS bundle read) cross-referenced against official docs. Where they conflicted, the
source won and the contradiction was root-caused (see §4).

## 1. The two-axis model (the thing that was tangled)

Two orthogonal axes → four cells. **Scope** (global/user vs local/project) × **Surface**
(rules/instructions vs subagents).

|            | **Rules/instructions** (auto-**injected**) | **Subagents** (auto-**available to spawn**) |
|------------|--------------------------------------------|---------------------------------------------|
| **Global** (every session) | Claude `~/.claude/CLAUDE.md`(+@imports) · Codex `~/.codex/AGENTS.md` · Gemini `~/.gemini/GEMINI.md` | Claude `~/.claude/agents/` · Codex `~/.codex/agents/*.toml` · Gemini `~/.gemini/agents/*.md` |
| **Local** (one project) | Claude `.claude/rules/`(+`CLAUDE.md`) · Codex project/nested `AGENTS.md` · Gemini project/nested `GEMINI.md` | Claude `.claude/agents/` · Gemini `<proj>/.gemini/agents/` · ~~Codex~~ (inert, X3) |

## 2. Invocation model — the critical distinction

- **Rules are auto-injected** into every session's context (project rules load when cwd is in that project).
- **Subagents are auto-*discovered* and made *available to spawn*, NOT injected.** All three tools
  expose them as a delegate/Task tool (Claude Task tool / `@`-mention; Gemini delegate/AgentTool in a
  *separate context loop*; Codex "subagent threads"). "4 general agents auto-load in every session" =
  they become **invocable everywhere**, not dumped into context (4 injected system prompts would blow
  the context budget every turn).

## 3. Per-tool discovery dirs (source-confirmed)

| Tool | Global subagents | Project subagents | Project-scope works? | Source of truth |
|------|------------------|-------------------|----------------------|-----------------|
| **Claude 2.1.202** | `~/.claude/agents/` | `.claude/agents/` — walks up cwd→repo-root, nested, recursive; v2.1.178+ closest-name-wins | **yes** | binary onboarding text lists both scopes; docs |
| **Codex 0.142.5** | `~/.codex/agents/*.toml` | `.codex/agents/` — **INERT** (`NO_SUCH_AGENT`) | **no** | X3 live model-turn + binary |
| **Gemini 0.46.0** | `~/.gemini/agents/*.md` | `<proj>/.gemini/agents/*.md` | **yes** | `join(geminiDir,"agents")`, geminiDir from `homedir()/.gemini` & `workspaceDir/.gemini` — both enumerated |

**Claude precedence** (high→low): managed settings → `--agents` flag → project → user → plugin.
Same name → higher scope wins.

**Codex TOML schema de-risked:** `developer_instructions`, `model`, `reasoning_effort` are all real
interned strings in the 0.142.5 binary — corroborates PRD FR3's doc-sourced field names ahead of slice #3.

## 4. The `.agents/` question — resolved (was a contradiction)

Mid-trace, Gemini's `AGENTS_DIR_NAME = ".agents"` (`~/.agents/`, `<proj>/.agents/`) looked like the
subagent dir. It is **not**. Root cause: `.agents/` is the **emerging cross-tool convention for skills
+ plugins**, distinct from subagents:

- Gemini: `getGlobalAgentsDir()` → `~/.agents/` feeds `~/.agents/skills` and the plugin marketplace.
- Codex: `~/.agents/plugins/marketplace.json` and `<repo-root>/.agents/plugins/marketplace.json` (identical convention).
- Gemini **subagents** use `.gemini/agents/` (via `discoverAgents(geminiDir,…)`); Claude uses `.claude/agents/`; Codex uses `.codex/agents/`.

**Consequence for agup:** you **cannot** write subagents once to a shared `.agents/` and have all tools
read them. Per-tool subagent dirs are mandatory — reaffirms the compose-per-adapter premise (D3).
`.agents/` (skills+plugins) is out of v0.3 scope but is a cross-tool convention worth watching.

## 5. Rules — global vs local, decisively

> **SUPERSEDED** — the real basis for `--local` is subagent file-read scope under sandboxing,
> NOT path-scoping. See `1836e78bf8a3-research-subagent-read-scope.md`. The bullets below are
> kept for history; the "no path/glob scoping" reason is not the operative one.

- **Universal rule** (want it in every project) → the tool's **user-level file** (`~/.claude/CLAUDE.md`,
  `~/.codex/AGENTS.md`, `~/.gemini/GEMINI.md`), delivered once by `agup sync`. No local copy needed.
- **Project-specific rule** → delivered into the project's carrier by `agup sync --local`. The verified
  reason (see superseding artifact): a subagent's file-read tools are project/workspace-scoped on Gemini
  and Claude, so a rule must live **inside the project** for a subagent to read it by reference.

## 6. Answers to the four questions

1. **Discovery dirs per scope** — §3 table.
2. **Injected vs available-to-spawn** — subagents are available-to-spawn on all three; rules are injected (§2).
3. **Project-scope subagent discovery works?** — **Claude yes, Gemini yes** (source-confirmed), **Codex no**
   (inert). FR15 "×2, drop Codex" is correct; slice-#8 probe downgrades from go/no-go gate to smoke-confirm.
4. **Rules global vs local merge** — every tool: one global user-level file (injected everywhere) + project/
   nested files (injected in-project); no glob scoping anywhere → project-specific needs local delivery.

## Confidence & residuals

- **High** — installed-binary source + official docs agree on every point after §4 was resolved.
- **Residual (low):** live model-turn *spawn* still unconfirmed for Claude (auth) & Gemini (dead free-tier);
  discovery+load+schema are source-confirmed, so slice-#8 is confirmation not de-risking.
- **New watch item:** `.agents/` cross-tool skills+plugins convention (Codex+Gemini) — out of v0.3 scope.

## Impact on the v0.3 epic

- FR15 / slice-#8 de-risked; epic scope unchanged.
- Slice #8's probe = smoke-confirm, not a gate.
- Add open question: "watch `.agents/` cross-tool convention (skills+plugins)".
