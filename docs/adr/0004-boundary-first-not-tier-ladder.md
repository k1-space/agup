---
status: accepted
date: 2026-07-18
---

# ADR 0004 — Boundary-first permissions, not a tier ladder

We replaced the planned 4-tier permission ladder (base/trusted/permissive/yolo — "LOCKED" in `archive/plans/26-07-15-settings-tiers-matrix.md`, filed as agup epic #119) with a boundary-first model: a small global **Invariant Core** plus one per-project **Sandbox Definition** (writable scope, reachable hosts, injected credentials). Inside the boundary everything is allowed; outside-world capabilities exist only via deliberately injected scoped credentials (**Capability by Injection**); in autonomous runs an OS denial is final — no prompts, no classifier escalation, no sandbox-off escape (**Locked Means Locked**).

Why: prompts stall unattended loops, and the sandbox-off escape hatch (used today for commit hooks, rtk state, network) voids the boundary — permission lists/tiers were compensation for a mis-fitted wall. Tiers collapse into room definitions: "yolo" = a greenfield room with keys; "restricted" = a tight room without keys. One mechanism.

One definition, three runtimes as enforcement translators: **Open World** (no sandbox, human present, invariant core only), **Native Sandbox** (the CLI's own sandbox — Claude Code first, Codex/Gemini later), **Custom Container** (Docker or sandbox-cloud + Agent SDK; we own the walls). Adding an agent = adding a translator, never touching definitions. _(2026-07-19: the sandbox is the default and always on; Open World is a rare, deliberate exception, not a co-equal runtime — the runtimes are delivery targets for one wall definition. See ADR 0002's lean-alignment update and `.tmp/agup-scaffolding/use-cases.md`.)_

Consequences: `policy/matrix.yaml` (since distilled to `policy/inventory.yaml`; original in `archive/plans/`) and the tier-profile plan are superseded (kept for the risk-per-capability inventory, which feeds Invariant Core and definition defaults). Epic #119 needs reframing. Prerequisite before any translator work: a normal commit (lefthook) and rtk state writes must succeed inside Claude Code's sandbox without escape.
