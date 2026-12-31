---
status: reference
date: 2026-07-19
purpose: ownership + overlap map across config-agents / agup / skillshare — pre-work for the agup DDD refactor
method: two Explore sub-agents (agup, skillshare) + direct read of config-agents; every claim cites file:line
---

# The three surfaces — who owns what, and where they touch

Three tools share one machine and one write target (`~/.claude`). This maps what each **owns**, what
each **reads/writes**, and the **seams** the refactor must decide. Claims are **Verified** (we read the
code/config) unless marked otherwise.

---

## 1. The three surfaces at a glance

| Surface | Path | What it is | Owns (source of truth) | Reads | Writes |
|---|---|---|---|---|---|
| **config-agents** | `~/.config/agents` | Canonical **content** repo. Chezmoi-synced, **not git**. | Instructions, rules, subagents, Invariant-Core settings. *(Designed but absent: the sandbox library — see §4.)* | — (hand-edited) | — (agup reads it) |
| **agup** | `~/workspace/lab/agup` | The **sync mechanism**. Bun + TypeScript, zero runtime deps, git. | The compose→materialize logic. | `config-agents` (**read-only**) | `~/.claude`, `~/.codex`, `~/.gemini` (CLAUDE.md, settings, agents/) + `~/.cache/agup` + `~/.local/state/agup` |
| **skillshare** | `~/skills` (+ `~/.config/skillshare`) | The **skills distributor**. Go binary (Homebrew), git. | The skills library `~/skills`. | `~/skills` | `~/.claude/skills`, `~/.codex/skills`, `~/.gemini/skills` (symlinks + manifest) |

One sentence each:
- **config-agents** is the *what* (canonical instructions/rules/settings).
- **agup** is the *how it reaches Claude/Codex/Gemini* (composes the canonical tree into each tool's global config).
- **skillshare** is a *separate delivery pipe for skills only* (symlinks `~/skills` into each tool's `skills/`).

---

## 2. The physical overlap: `~/.claude/` is written by two tools

```
~/.claude/
├── CLAUDE.md            ← agup        (symlink → ~/.cache/agup/.out/claude/CLAUDE.md)
├── settings.json        ← agup        (fully owned; replaced, not merged; foreign-guard unless --force)
├── settings.local.json  ← NEITHER     (deliberately never touched)
├── agents/*.md          ← agup        (subagents, composed from config-agents/base/subagents)
└── skills/              ← skillshare  (symlinks into ~/skills + .skillshare-manifest.json)
```

They **coexist by convention, not coordination.** Different subpaths, and neither reads the other's
manifest. agup tracks its writes in `~/.local/state/agup/managed-files.json`; skillshare tracks its writes
in `~/.claude/skills/.skillshare-manifest.json`. **Verified disjoint today** — every entry in
`~/.claude/skills/` is a skillshare symlink; agup has no `skills` code path (one stray comment aside).

---

## 3. Ownership — the clean lines (already settled)

- **config-agents README declares it:** *"Skills are out of scope — skillshare owns `~/skills/`."* So
  content-vs-skills is a settled boundary.
- **agup reads config-agents, never writes back.** Confirmed: no write site targets `$AGENTS_HOME`; every
  write goes to a cache/home/state root (agup `sync.ts:243/247/343/408/500`).
- **skillshare never touches config-agents.** Its sources are `~/skills` + an empty `~/agents`; that path is
  absent from both its configs.
- **Three tools, three concerns:** content (config-agents) → sync (agup) → global config; skills (`~/skills`)
  → skillshare → `skills/`. No two tools own the same *source*.

---

## 4. The big gap — designed vs built

The plan (ADR 0002 + config-agents `CONTEXT.md`) describes a **per-project sandbox system** that **does not
exist in either tool yet**:

| Designed (CONTEXT.md / ADR 0002) | Reality |
|---|---|
| A **sandbox library** in config-agents: `templates/` + `features/` + `toolchains/` | **Missing** — config-agents has only `base/`, `claude/`, `policy/`. *(Verified: dirs absent.)* |
| `agup create` scaffolds `.agents/sandbox.yaml`; `agup add` layers features | **Missing** — agup has exactly **one** command, `sync`. No create/add/check. *(Verified — map-agup.)* |
| `agup check` gates loops | Only an npm script (`bun run check` = format+lint+typecheck+test), not a CLI verb. |

So **agup spans two concerns**, one built and one only designed:

1. **Global config sync** *(built, v0.3)* — one canonical tree → every tool's **global** config. This is all
   agup does today.
2. **Per-project sandbox bootstrap** *(designed in **ADR 0002**, not built)* — library
   (`templates/features/toolchains`) → per-project `.agents/sandbox.yaml` → generated
   `.agents/claude.settings.json`, handed to the session via `claude --settings`. This is what Phase 0
   proved the primitives for. *(agup's own `plans/v0.4` docs describe an older "Docker sandbox bootstrapper"
   idea — those are **SUPERSEDED**; they predate the boundary-first native-sandbox pivot. ADR 0002 is the
   authority.)*

**These are one tool, two scopes — settled by ADR 0002:** `agup sync` stays global; `create`/`add`/`check`
add the per-project scope on the same core.

---

## 5. Open questions the refactor must answer

1. ~~One tool or two?~~ **SETTLED (ADR 0002): one tool.** `agup sync` stays global; `create`/`add`/`check`
   add the per-project scope on the same core. Not an open question — kept here only to mark it closed.
2. **Where does the sandbox library live?** ADR 0002/CONTEXT.md put `templates/features/toolchains` in
   **config-agents**; agup consumes them. Confirm that ownership before building `create`/`add`.
3. **Who coordinates `~/.claude` writes?** Nobody does today (agup + skillshare are disjoint by luck of
   subpath). Acceptable, or does the shared parent need a shared manifest / a documented rule?
4. **Two glossaries, two ADR sets.** config-agents `CONTEXT.md` (permissions vocabulary: Sandbox Definition,
   Template, Feature, Toolchain, Mode) **and** agup `CONTEXT.md` (sync vocabulary: Adapter, Canonical source,
   Rule, Composed file) describe **different concerns**. When sandbox-scaffolding lands in agup, decide:
   merge the vocabularies or keep the permissions-vs-sync split explicit.
5. **`~/agents` (skillshare's empty agents source) vs agup's subagent sync.** Both could target agent dirs;
   dormant today. Settle ownership before either populates `~/agents`.

---

## 6. The refactor seam (for the next step — agup DDD/TDD)

From map-agup's inventory of `~/workspace/lab/agup/src/`:

- **Primary target: `src/lib/sync.ts` (515 lines).** Per agent it interleaves reads (`readdirSync`,
  rule-walk) + pure transforms + writes + `SyncOp` logging in one loop. This is the module to split.
- **Already pure (independently testable, no I/O):** `compose.ts`, `rule.ts`, `effort.ts`, `version.ts`,
  `codex-config.ts` (~470 lines, the deepest pure module), `subagent-codex.ts`, `subagent-gemini.ts`,
  `adapter.ts` (data + path-builders).
- **I/O funnel:** `fs.ts` (every raw write lives here), `manifest.ts`, `footprint.ts`, `agents-home.ts`,
  `output-root.ts`.
- **The seam is half-cut already:** `SyncOp[]` is effectively an ordered plan/audit log → a pure **planner**
  (source content → `SyncOp[]`) + a thin **executor** (run the ops) is the natural split. Lift the reads and
  writes out of `sync.ts`; the pure transforms + `fs.ts` are already isolated.
- **agup already has the rubric:** `CODE_STANDARDS.md` (MOD-1..7 deep modules), its own `CONTEXT.md`, TST
  standards, 3 ADRs. `sync.ts` is the module most in tension with it.
- **`agup-verify`** (separate repo) empirically checks *where each real CLI reads config* — the ground truth
  behind agup's write-target assumptions. Not a code dependency.

---

## Evidence

- **config-agents:** `~/.config/agents/README.md` (scope + "skills out of scope"), `CONTEXT.md` (permissions
  glossary), `docs/adr/0002-*` (the designed library); `templates/features/toolchains` absent (verified `ls`).
- **agup:** mapped by Explore sub-agent — `src/cli.ts` (one command), `src/commands/sync.ts` (composition
  root), `src/lib/sync.ts:243/247/343/408/500` (write sites), `adapter.ts` (read sources + targets),
  `package.json` (v0.3.0, Bun, zero deps, ~280 tests). agup's own `CONTEXT.md` + `CODE_STANDARDS.md`.
- **skillshare:** mapped by Explore sub-agent — global cfg `~/.config/skillshare/config.yaml`, manifest
  `~/.claude/skills/.skillshare-manifest.json`, registry `~/skills/.metadata.json`; sources `~/skills` +
  (empty) `~/agents`; targets `~/.{claude,codex,gemini}/skills`.
