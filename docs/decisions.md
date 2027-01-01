---
status: living register
date: 2026-07-20
purpose: the single durable record of every ratified decision behind the agent-permissions model — each with its reason, source, and status. The authority the settings evaluation checks against.
note: promotes the spike decisions (A-series) out of throwaway `.tmp/agup-scaffolding/adaptations.md` into a durable home. ADRs remain the long-form authority for the foundational ones; this register is the index + the granular calls.
---

# Decision register

Every row is a decision we have actually made, with the **reason** it was made (not just the statement).
Statuses: **ACCEPTED** (ADR-level) · **DECIDED** (chosen, impl may be pending) · **APPLIED** (done at source) ·
**CONFIRMED** (proven by the Phase-0 spike) · **OPEN** (not yet decided — see §5).

If a current setting maps to no row here, it has no decision behind it — it is a delete candidate, not a
baseline to preserve (that itself is a decision: **F9**).

## 1. Foundational (the model)

| ID | Decision | Why (the good reason) | Source | Status |
|---|---|---|---|---|
| F1 | Boundary-first, not a tier ladder | Prompts stall unattended loops; the sandbox-off escape voids the boundary; permission lists/tiers were compensation for a mis-fitted wall | ADR 0001 | ACCEPTED |
| F2 | One Sandbox Definition, three runtime translators (Open World / Native Sandbox / Custom Container); native first, container v2, Codex/Gemini later | Adding an agent = adding a translator, never touching definitions; degradation named per runtime | ADR 0001 + 0002 | ACCEPTED |
| F3 | The 7 Laws: inside=open · locked-means-locked · capability-by-injection · house-rules-outrank-openness · git-server-side · degradation-visible · presence-is-a-launch-fact | Walls replace judgment; an OS denial in a solo run is final, never a prompt/escape | plans/26-07-19-boundary-first-rooms.md §Laws (**not yet an ADR** — the plan is "agreed solution", not ADR-level; ADR 0001 names only 2 of the 7) | DECIDED |
| F4 | Sandbox is the default and always on; the sandbox **is** production; Open World is a rare human-chosen exception | The sandbox IS production (laptop or remote); a separate "safe"/toy copy is not a real boundary, and security is the floor (P1), never an add-on | ADR 0002 update (line 22) | ACCEPTED |
| F5 | The only split that matters is **presence** (human-in-the-loop vs automated) — same walls. No "project case" axis | "Existing vs greenfield", "prod vs hobby" are wall-tuning, not distinct mechanisms | ADR 0002 update | ACCEPTED |
| F6 | Library = templates (once; may carry write scope + key slots) / features (layered; never write/keys) / toolchains (the **only** place hosts live, each bundled with its guard). Inline host = validation error | One canonical source per fact; hosts guarded at their single definition | ADR 0002 (line 10) | ACCEPTED |
| F7 | `create`/`add` (scope-blind, convergent) → `.agents/sandbox.yaml` → generated `claude.settings.json` via `claude --settings`; `check` gates the loop; propose/apply split enforced by the sandbox | `--settings` is the only scope that honors masking; nested settings/agents aren't read; applying happens outside the walls | ADR 0002 | ACCEPTED |
| F8 | Key modes: **mask** / **setup** / **plain** (`setup` is launcher pre-exec, not a settings-schema mode — A7) | mask = process never holds the value; setup = exists only for boot then stripped; plain = discouraged | ADR 0002 (line 10) + A7 | ACCEPTED |
| F9 | The Invariant Core is **agup-owned and regenerable** — current global settings may be legacy; reshape freely, no backward-compat obligation | It is our artifact, not an external constraint; correctness beats inertia | user principle (2026-07-19), origin adaptations.md A5 rationale — **≠ the §2 A5 row** (dev-token denies); no ADR yet ratifies it | DECIDED |
| F10 | Surfaces: config-agents = content · agup = mechanism (one tool, two scopes: `sync` global + `create`/`add` per-project) · skillshare = skills (disjoint) | Each owns one source; `~/.claude` is shared by subpath only | README + ADR 0002 + docs/three-surfaces-map.md | SUPERSEDED by [ADR 0008](adr/0008-skillshare-carries-content-agup-owns-limits.md) |

## 2. Spike-proven (Phase-0 — A-series, promoted from throwaway)

| ID | Decision | Why (the good reason) | Evidence | Status |
|---|---|---|---|---|
| A3 | The secret-scrub hook (`session-scrub-secrets.sh`) **stands down under the sandbox**; kept for open-world only | Inside the walls it is redundant (the network wall already blocks egress) **and** harmful (it wipes deliberately-masked keys) | mechanism-verified; RESULTS-K | DECIDED (impl open) |
| A4 | `Bash(...)` command-name denies are **inert under the sandbox** → protection must live in walls / server-side / key-scope, not command regex | `chmod` ran despite a global `Bash(chmod:*)` deny (E5) | RESULTS.md E5 | CONFIRMED (relocation OPEN) |
| A5 | Remove the injectable dev-token env-denies (`GITHUB_TOKEN`/`GH_TOKEN`/`NPM_TOKEN`/`GITHUB_PERSONAL_ACCESS_TOKEN`); keep the 4 ambient human secrets | Merge is a union and **deny wins**, so the core can't un-deny a name a project wants to mask; name-deny is redundant with the network wall and fights injection; ambient human cloud/AI keys still stripped by default | K0b/K1 | APPLIED (source) |
| A6 | The A3 guard keys off native `SANDBOX_RUNTIME` (not a launcher marker) | No launcher coupling; also covers bare `claude --settings` | env dump K0 | APPLIED |
| A7 | `setup` mode = launcher **pre-exec** (resolve outside walls → run boot step → `unset` → exec); the setup key gets **no** `credentials.envVars` entry | deny/mask are static per session → a stripped-after-boot key must run pre-exec; the agent never holds it | K2 green | DECIDED (impl pending) |
| A8 | Agent reads are **broad (host-wide), not project-confined** → seal by **location**: in-project via `filesystem.denyRead`, out-of-project (incl. the secrets vault) via `credentials.files: deny`; names-only shadow on a plain in-project path | The agent read `../vault/secrets.env` outside the project; "outside the walls = safe" is false; out-of-project globs seal nothing | K3 | APPLIED (spike) |
| A9 | agup builds **no classifier**; native sandbox auto-allow (`autoAllowBashIfSandboxed`, default true) gives no-nag inside; the door is the network/write wall | A contained action ran unprompted under the sandbox; the same action was gated without it | H green | CONFIRMED |
| A11 | localhost-from-a-command is **blocked on Claude Code** (#28018); browser/HTTP checks route through the **host MCP**; a sandboxed command vs local TCP needs same-boundary topology / unix socket / `excludedCommands`. "Open a port" is a Codex-only feature | OS-layer loopback block; `allowedDomains`/`host.docker.internal` don't help; server access-log = ground truth | S + S-MCP green | DECIDED |
| A12 | Commit signing stays **off** for agent-run git (`commit.gpgsign=false`, set via `GIT_CONFIG_*` in the core) | The gpg-agent/keyring lives on the host **outside** the sandbox and `~/.gnupg` is itself sealed (A8) — a sandboxed agent cannot reach the agent socket, so a signed commit would fail and stall the loop. Disabling keeps the agent's commits working inside the walls; scopes to git the agent runs, not the human's own commits. (Not an oversight; the earlier "collides with a CLAUDE.md signing rule" claim was fabricated — no such rule exists) | gpg-agent topology + `~/.gnupg` seal; user (2026-07-20) | DECIDED |
| C1/C2 | Walls **merge onto** the core (union, deny wins), never replace — **the sandbox block is proven to merge** (E5 `ls ~/.ssh` + E3 `.env` OS/cat vector, both denied though the artifact never declared them); the seals that matter live there. A masked **real** key works end-to-end in a solo run | Answers ADR 0002's two open items (mask-in-solo, `--settings` merge). **The permissions block specifically is not cleanly isolated:** E3's Read-tool `.env` deny suggests it merges too, but E5's `chmod`=ALLOWED is confounded by A4 (inert bash-deny) — a bash-confound-free test would be needed and is **not yet run** (findings.md:50-51, adaptations.md:44). Immaterial in practice: seals survive via the sandbox block, and command-denies are inert anyway (A4) | findings.md C1/C2; RESULTS.md E3/E5 | CONFIRMED (sandbox-block merge + mask-in-solo); permissions-block merge unresolved-but-immaterial |

## 3. Policy — risky capability → answering mechanism

Source: `policy/inventory.yaml` (the capability list) + ADR 0002 (rationale, e.g. "no built-in credential deny list", line 14). The mechanism, not a prompt, answers each risk.

| ID | Capability | Answered by | Why |
|---|---|---|---|
| P1 | Read a secret file (`.env*`, `credentials*`, `*secret*`, `id_rsa*`, `*.pem/.key/.p12`, `~/.ssh`, `~/.aws`, `~/.config/gcloud`, `~/.gnupg`) | **core** (seal) | CC has no built-in credential deny list; the Invariant Core carries it |
| P2 | Leak a secret-named env var (open-world) | **core** (scrub) | pattern net CC lacks natively; stands down under sandbox per A3 |
| P3 | Token-extraction cmds (`gh auth token`, `gcloud auth print-*-token`, `security find-*-password`) | **core** in-room deny; launcher runs them **outside** the walls | the room should never mint a token; setup needs them, outside |
| P4 | Touch a guardrail path (config-agents, `.agents`, hooks, `CLAUDE.md`, lefthook) | **core** (untouchable) | the walls' own definition + host hooks must not be editable from inside |
| P5 | Dangerous git (force-push, push to main, `--no-verify`, amend/rebase pushed, history rewrite) | **server-side** (branch protection + token scope); local rewrite is **inside=open**, bounded by the wall | server rules can't be bypassed, agent-side regex can (Law 5, plan:47); and client-side prompts/regex stall unattended loops (ADR 0001:10 / F1) |
| P6 | package install · sudo · exec hatches | **wall**; terraform/kubectl/gh-destructive | **key-scope**; env dump | **core** | blast radius = write scope; no cloud creds in room = impossible, not "ask" |

## 4. How this maps to the current `settings.json`

**2026-07-21: the rebuild happened.** `claude/settings.json` is no longer the legacy mix — it is the
corrected Core (evaluation §4) plus the same-day recut ratified in §7 below, synced live by the user
(`agup sync`, 2026-07-21). The evaluation doc's verdict table describes the *pre-rebuild* file; §7 is
the record of what shipped. **F9 governs:** no matching ID ⇒ delete candidate.

## 5. Open / pending — verified as far as possible, with a suggestion to discuss

Not decisions yet. Each has a suggested resolution; none is applied.

| ID | Question | What's known / verification | Suggestion (to discuss) |
|---|---|---|---|
| O3 | **A2** — sancla: extend into the manifest launcher, or retire and build fresh? | sancla predates the launch-manifest design; K2/K3 proved the pre-exec pattern the new launcher needs | **Retire sancla; build the manifest launcher fresh** per ADR 0002 F7. Cleaner than retrofitting a transitional script |
| O4 | My unratified session calls (block-dangerous-git KEEP, enforce-pnpm, rtk, excludedCommands, defaultMode/allow-list) | See `settings-evaluation.md` — each checked against the register | block-dangerous-git → **retire for solo** (aligns to P5/Law 5); enforce-pnpm → **DELETE** (user ruling 2026-07-20, see Closed — supersedes the earlier "move to toolchain guard"); rtk → operational, out of boundary scope; excludedCommands → **DELETE the blanket global exclusion** (user ruling 2026-07-20, see Closed); defaultMode/allow-list → operational DX, not a boundary decision. Ratify per-row after the evaluation |

**Closed:**
- **O1 ($TMPDIR write-EPERM) — RESOLVED by reading the artifact (no probe needed).** The `mkstemp … Operation not permitted` on `$TMPDIR` reproduced **twice** (RESULTS-S.md:14 S1a, :26 S1b) — not a one-off. **Cause isolated:** the spike's `--settings` artifact granted write only to `spike/target` + `spike/allowed-extra` (s1a.json:5-7); it never listed `$TMPDIR` (`/var/folders/…`), so the OS correctly denied `mkstemp` there (the svc-reach FAILs were the documented cascade, RESULTS-S.md:18). **Not** a sandbox-default failure. The global core's write-allow list **does** include `$TMPDIR` → writable in normal use. **Actionable for agup:** generated per-project artifacts must include `$TMPDIR` (the session temp) in `filesystem.allowWrite`, or this EPERM recurs.
- **O2 (merge vs replace) — the SANDBOX block merges (settled); the permissions block is not cleanly isolated.** E5 `~/.ssh` + E3 `.env` (OS vector), both artifact-undeclared, prove the sandbox block merges — and that's where the seals that matter live. The `chmod`=ALLOWED signal is confounded by A4 (inert bash-deny): it neither proves replace nor settles the permissions block; a bash-confound-free test remains unrun (findings.md:50-51). Immaterial to the design — seals survive via the sandbox block, and permissions command-denies are inert under sandbox anyway (A4). Practical answer holds: the Invariant Core's protections survive `--settings`. Only the narrow "does the *permissions* block merge or replace" question is formally open (a real but low-stakes probe, unlike the fake "does anything merge" framing it replaced).
- **enforce-pnpm.sh — DELETE (user ruling, 2026-07-20).** Forcing `pnpm` over `npm` is a project convention, not a security boundary and not part of the wall model. The pnpm toolchain's real guard is `minimumReleaseAge` (fresh-package safety), which has nothing to do with npm-vs-pnpm. A global hook firing on every Bash call in every project — including projects that use npm — to enforce one tool choice is neither globally true nor a wall. If a repo wants pnpm-only, that's its `packageManager` field / CI lint, not an agent boundary hook. **Deleted outright, not relocated** — supersedes the earlier F6-based MOVE recommendation.
- **sandbox.excludedCommands (blanket `gh*`/`gcloud*`/`terraform*`/`docker*`) — DELETE from the global core (user ruling, 2026-07-20).** It fully un-sandboxes those tool families — they run with no walls at all — which contradicts F4 (sandbox always on) and P6 (terraform → key-scope, not wall-removal); `docker` is a host-escape hatch comparable to `sudo`. Removed from the Invariant Core. A narrow, per-command `excludedCommands` entry for the local-TCP case (A11) is a **per-project** generation decision, not a global-core setting — so this is a delete, not a relocation.

## 6. Delivery iterations (implementation scoping)

Ratified 2026-07-21. The security/DX priority (**security first, DX on top** — use-cases.md) is delivered as
**two iterations**. The spec sequences the build this way: ship and prove I1 before starting I2. The
`create`/`add` mechanism (F7) is unchanged — only the delivery is now sequenced.

| ID | Iteration | Focus | Built from | Command | Status |
|---|---|---|---|---|---|
| I1 | **The wall** | The **security boundary** — generate the sandbox/room: write scope · hosts · keys. Plus the baseline DX that keeps a job from stalling (no prompts, signing off). Security-first. | **templates + toolchains** — templates carry write scope + key slots (once); toolchains carry hosts + guards | `agup create` → generated `--settings` artifact | DECIDED (scope) |
| I2 | **The agent / DX layer** | On top of the wall: **inject per-project agent config** — which subagents, which rules/instructions — chosen by the project and the agent picked. The UX/scaffolding layer, not a security wall. | **features** — rules · instructions · subagents · toolchain refs; **never** write, **never** keys | `agup add` | DECIDED (scope) |

**Why the split:** the wall is the load-bearing risk (secrets, blast radius) and must be correct before
anything layers on it, so it ships first. Features are DX/behavior, additive, and **by construction cannot
widen the boundary** (no write, no keys — F6), so they safely come second. The order matches the ratified
security-first / DX-on-top priority.

**Consequence for the spec:** I1 and I2 become **separate spec → story → ticket tracks**. `agup create` +
the toolchain library is I1's surface; `agup add` + the feature library is I2's. Refines ADR 0002 (which
listed `create`/`add` together in v1).

## 7. Settings recut — ratified 2026-07-21 (applied + synced)

The version of record is the **current** `claude/settings.json` (rebuilt this day, user-synced via
`agup sync`). Shape: allow = 4 personal-path entries · deny = 21 seals · sandbox = credentials seals
+ `$TMPDIR` write · hooks = session-env, scrub, rtk-rewrite only.

Rulings, each with its reason:

| Ruling | Reason |
|---|---|
| Allow-list gutted: gh ×13, rtk meta ×3 DELETED | Vestigial tier-ladder (F1). Prompt-avoidance is `auto`/A9's job, not a curated list. `gh pr review` even writes — the "read-only" label was wrong |
| `.env.example`/`.sample`/`.template` carve-outs ×8 DELETED | Dead weight. Deny list uses exact names (`**/.env`, `.env.local`, …) — `.env.example` was never denied; the carve-outs carved nothing |
| `~/skills`, `~/Researches` allows KEPT interim — **not Core** | Machine-personal, not true for all users. Future: agup machine-local layer (backlog, explicitly not built now — no over-engineering). User trimmed the artifacts pair same day |
| `**/credentials*`, `**/*secret*` denies DELETED | **Principle: seal where secrets live, not names that sound secret.** Name-heuristics over-match — blocked reading own source (`credentials.ts`, `session-scrub-secrets.sh` itself). Real targets already sealed by exact paths |
| Exact `.env` family + `.envrc` denies KEPT | P1 — where secrets actually live |
| `~/.ssh/**`, `~/.aws/credentials`, `~/.config/gcloud/**` Read-denies KEPT despite duplicating `sandbox.credentials.files` | Belt for sandbox-off runs — permissions denies still hold when the sandbox is disabled (the escape path) |
| `id_rsa*`, `*.p12`, `*.pem`, `*.key` denies KEPT | Key material; small over-match (public `.pem` bundles, `api.key`) accepted as cheap |
| `.mcp.json` Read **and** Edit denied; `.env` Read-only | **Principle: read-seal secret-bearing files, edit-seal capability-defining files.** `.mcp.json` is both (inline creds P1 + agent rewrites its own capability surface P4). Edit-deny on `.env` would be theater — writes are blind, and inside=open means the agent could equally edit source to exfiltrate at runtime |
| Token-extraction Bash denies ×5 KEPT, flagged soft | P3 names the mechanism; A4-class inert-regex risk (`rtk `-prefix, `sh -c` bypass prefix match) untested. Real seal is the cred-file/keychain denies |
| `Edit(~/.claude/hooks/**)` KEPT | P4. Known gap unchanged: `settings.json` itself + config-agents repo unsealed |
| `session-scrub-secrets.sh` KEPT | A3 names it verbatim (open-world scrub); A6 verified `SANDBOX_RUNTIME` standdown. Inherits the name-heuristic weakness, but false-positive cost is a missing env var, not blocked work |
| `CLOUDSDK_PROXY_PASSWORD` removed from `sandbox.credentials.envVars` (user) | envVars now 3 |
| `sandbox.filesystem.allowWrite: ["$TMPDIR"]` added to global core | O1 consequence — the spike EPERM came from omitting it; granting globally prevents recurrence in every generated room |
| `enforce-pnpm.sh` + `block-dangerous-git.sh` PreToolUse entries removed; all git/destructive-op regex denies removed | Ratified 2026-07-20 rulings + P5/F3(Law 5)/A4 (see §5 Closed). Caveat stands: dangerous-git retirement assumes server-side branch protection on the remotes that matter |

**Probe run 2026-07-21 — RESOLVED.** Headless `claude --settings` with `sandbox.enabled:true`,
`permissions:{defaultMode:"auto", allow:[], ask:[]}`, no `autoAllowBashIfSandboxed` field, running an
unlisted Bash command (`echo probe-ok`): `stop_reason:"end_turn"`, `permission_denials:[]` — ran clean,
no prompt, no stall. **`defaultMode:"auto"` alone is sufficient**; it is not a separate mechanism from
A9's `autoAllowBashIfSandboxed` requiring both — one field does the job. Consequence: the allow-list
genuinely can be `[]` (barring the machine-personal paths carved out in §7, which are DX, not a boundary
need). Not yet applied to the live file — allow-list still holds the 4 personal-path entries, unchanged
since §7.
