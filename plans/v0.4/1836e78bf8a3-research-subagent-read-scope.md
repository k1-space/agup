---
session: 310384e7-a206-4a28-a642-1836e78bf8a3
skill: research
timestamp: 2026-07-07
sources: installed CLIs (sandbox profiles + file-tool path-validation source) + Claude/Codex/Gemini docs + tracked GitHub issues
cli-versions: Claude Code 2.1.202 · codex-cli 0.142.5 · gemini-cli 0.46.0
supersedes: the --local justification in 1836e78bf8a3-research-agent-loading-scopes.md §5 and the PRD D6/FR14 "path-scoping" framing
---

# Research — subagent file-read scope under sandboxing (the true basis for `sync --local`)

## Question

Can a spawned subagent read rules from **one global location** (read-by-reference — the
coordinator hands the subagent a path), or must rules be delivered **into the project**?
This decides whether `sync --local` is needed and *why*.

## Answer: subagent reads are project-scoped on 2 of 3 tools → rules must live in-project

| Tool | Subagent can read a **global** path (`~/.config/agents/…`)? | Mechanism (source-verified) |
|------|-----------------------------------------------------------|------------------------------|
| **Codex 0.142.5** | **Yes** | Sandbox restricts *writes*, not reads. Seatbelt read-only profile = `(allow file-read*)` + `(deny file-write*)`; read-only *and* workspace-write both read anywhere. (Optional `ReadOnlyAccess` v0.100+ can restrict reads, off by default.) |
| **Gemini 0.46.0** | **No** | `read_file` → `validatePathAccess()` → `WorkspaceContext.isPathReadable()`. Out-of-workspace path throws *"Path not in workspace… outside the allowed workspace directories."* Docs confirm all fs tools (glob/read_file/write_file/list_directory/replace) must validate the path is a child of a WorkspaceContext dir. `--include-directories` escape is **broken for read_file** (issue #13669). |
| **Claude 2.1.202** | **Not reliably** | Default read scope = launch dir. `additionalDirectories` does **not** grant Read outside project (bug #29013, EPERM); **subagents denied external Read even with explicit `allow` rules** (#56686); no per-subagent cwd/dirs (#31940, open FR). |

**The only location all three subagents can reliably read is inside the project root** —
Gemini's workspace, Claude's cwd, and readable-anyway for Codex. Read-by-reference from a
single *global* dir works reliably **only on Codex**.

## What `--local` actually is (corrected foundation)

Neither prior framing was right:
- v0.2 premise: "Claude path-scoping is **broken**." — wrong mechanism.
- v0.3 PRD reframe (D6): "path-scoping is **absent** → project delivery still needed." — right
  conclusion, wrong reason.

The verified reason:

> **Subagent file-read access is sandbox/workspace-scoped. For a subagent to read a rule *by
> reference*, that rule must live inside the project. `sync --local` is what puts it there.**

`--local` is not a discardable workaround — it is the load-bearing mechanism that makes
read-by-reference work across tools. Retire all "path-scoping" language.

## The intended design (operator model, now feasible)

- **Global instructions** → the always-on `CLAUDE.md`/`AGENTS.md` (small). Add one line:
  *"When you delegate a task, point the subagent at the relevant in-project rule file(s) by
  path and tell it to review/act against them."*
- **Rules** → delivered **into the project** by `agup sync --local` (canonical source stays
  `$AGENTS_HOME`; agup copies the relevant rules in, git-excluded, idempotent).
- **Coordinator → subagent** → *"reviewer, read `.claude/rules/review.md`, review against it."*
  The subagent reads an in-project path → works on all three tools.
- **No baking / injecting / composing** rules into subagent definitions. Rules stay plain
  files in one place; that place is the project (except Codex, which can also read global).

## Contradictions / Unknowns

- Claude *can* be configured for global reads (a permissive main-session does it), but it is
  unreliable for **subagents** specifically — safe design assumes project-scoped reads.
- Gemini `--include-directories` *should* extend read scope but is reported broken for
  `read_file` (#13669) — do not rely on it; deliver into the project.
- Under Gemini/Claude sandbox *strict* profiles, even `~/.gemini`/`~/.claude` are not
  general tool-readable; the project root is the reliable carrier.

## Impact on v0.3

- **Keep `--local`**; re-found D6/FR14 on subagent read-scope-under-sandboxing, not path-scoping.
- O5 design contract: coordinator points subagents at **in-project** rule paths; `--local`
  guarantees those paths exist and are readable.
- O6 cleanup: retire "path-scoping broken/absent" language in code + docs; replace with the
  read-scope rationale.
- Confidence: **high** — source + docs + tracked bugs converge.
