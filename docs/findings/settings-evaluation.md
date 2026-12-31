---
status: evaluation
date: 2026-07-20
scope: /Users/k1/.config/agents/claude/settings.json against docs/decisions.md
sources: decisions.md; settings.json; block-dangerous-git.sh, enforce-pnpm.sh, session-scrub-secrets.sh, rtk-rewrite.sh, session-env.sh (all ~/.claude/hooks)
---

# Settings evaluation

Every verdict cites an ID from `decisions.md`, or says so when none exists (F9: no match = delete candidate).

## 1. Summary

29 settings/groups evaluated:

- **11 KEEP** — map to a decision (incl. `commit.gpgsign=false` → A12, corrected from a fabricated REMOVE)
- **5 REMOVE (contradicts)** — active decision says otherwise
- **1 REMOVE (no basis)** — no ID, no basis, no conflict — pure delete candidate (`WebFetch`/`WebSearch`/`Glob`/`Grep` blanket allows; a 2nd, `SUBPROCESS_ENV_SCRUB=0`, reclassified **VERIFY**: likely load-bearing for masking, do not delete blind)
- **1 MOVE** — right idea, wrong location per an ID (`~/.gnupg` → `credentials.files`). `enforce-pnpm.sh` was a 2nd MOVE, now **DELETE** per the user's 2026-07-20 ruling
- **9 OPERATIONAL** — personal/product prefs, out of boundary-model scope, not judged

Sharpest findings: `block-dangerous-git.sh` and the git-subset of `permissions.deny` both do exactly what P5/F3-Law-5 say protection must *not* do (client-side regex instead of server-side). The non-git deny subset includes `Bash(chmod:*)` verbatim — the literal command A4 already proved inert. And `permissions.deny` never protects `settings.json` itself, despite P4 calling guardrail paths "untouchable."

## 2. Per-setting verdict table

| Setting | What it does | Verdict | Decision | Note |
|---|---|---|---|---|
| `env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` | enables agent-teams feature | OPERATIONAL | — | product flag |
| `env.CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=80` | tunes autocompact threshold | OPERATIONAL | — | perf/DX |
| `env.CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` | disables auto-memory | OPERATIONAL | — | duplicates `autoMemoryEnabled:false` below — §5 |
| `env.CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=0` | disables CC's built-in fixed-category env scrub | VERIFY | — (A3 analogy only) | =0 lets masked/sentinel vars reach subprocesses — **same logic as** A3 (don't wipe masked keys). But **no ID confirms this var**: A6 is only about the scrub hook keying off `SANDBOX_RUNTIME`, A5 is only about removing dev-token denies — neither mentions `SUBPROCESS_ENV_SCRUB`. CC built-in behavior, semantics unverified; treat as VERIFY on its own footing — §5 item 1 |
| `env.GIT_CONFIG_*` → `commit.gpgsign=false` | disables commit signing for agent-run git | KEEP | A12 | gpg-agent + `~/.gnupg` are outside/sealed from the sandbox → a signed commit would fail; the earlier "collides with a CLAUDE.md git rule" was **fabricated** — grep confirms no signing rule exists in git.rules.md or CLAUDE.md |
| `sandbox.enabled=true` | sandbox on by default | KEEP | F4 | literal match |
| `sandbox.filesystem.denyRead=["~/.gnupg"]` | seals gnupg as if in-project | MOVE | A8 | out-of-project path like ssh/aws/gcloud — belongs in `credentials.files` |
| `sandbox.credentials.files` (ssh/aws/gcloud, deny) | seals 3 out-of-project cred dirs | KEEP | A8, P1 | correct mechanism + capability list |
| `sandbox.credentials.envVars` (4 ambient secrets) | seals 4 ambient human secrets | KEEP | A5 | exact match; dev tokens correctly absent |
| `sandbox.excludedCommands` (gh\*/gcloud\*/terraform\*/docker\*) | fully unsandboxes 4 tool families | REMOVE (delete) | user 2026-07-20 · P6 | fully un-sandboxes those tools (no walls) — contradicts F4 + P6; docker = host-escape hatch. **User ruling: delete the blanket from the global core.** A narrow per-command exception (A11) is a per-project concern, not a relocation; my-calls #4 |
| `permissions.allow` Bash DX-utils (~22 pat.) + `git add/commit/mv` | allow-lists common Bash cmds | REMOVE (contradicts) | F1 | vestigial tier-ladder; superseded once A9's field is actually set; my-calls #5 |
| `permissions.allow` gh read-only (13 pat.) | allow-lists gh pr/issue/run/repo reads | OPERATIONAL | — | likely dead weight once `gh *` is excludedCommands-unsandboxed — §5 |
| `WebFetch(*)`, `WebSearch(*)`, `Glob(*)`, `Grep(*)` | blanket-allows 4 tools | REMOVE (no basis) | — | `Grep(*)` may read secret-file contents the `Read` seal blocks — §5 |
| `Read`/`Edit` on artifacts/skills/Researches paths | allow-lists 3 personal dirs | OPERATIONAL | — | personal workflow |
| `.env.example`/`.sample`/`.template`/`.envrc.example` allows | carves non-secret examples out of the `.env*` seal | KEEP | P1 | refines, doesn't undermine, the seal |
| `rtk --version`/`gain:*`/`discover:*` allows | allow-lists rtk meta cmds | OPERATIONAL | O4 | explicitly "operational, out of scope" |
| `permissions.defaultMode="auto"`, `ask=[]` | no interactive prompts | KEEP | F1 | "prompts stall unattended loops" — correct citation is F1, not A9; my-calls #5 |
| secret-file `Read` denies (.env\*, credentials\*, \*secret\*, ~/.ssh/\*\*, ~/.aws/credentials, ~/.config/gcloud/\*\*, id_rsa\*, \*.pem/.key/.p12) | seals secret files | KEEP | P1 | literal capability-list match |
| `Read`/`Edit` `**/.mcp.json` | seals MCP config | KEEP | P1, P4 | carries inline creds (P1) + defines capability surface (P4); not literally itemized, closest fit |
| Bash denies, git subset (amend/-n/--no-verify/-a/--all, filter-branch/-repo, reflog delete, branch -D, update-ref -d, checkout --orphan, worktree remove --force) | blocks dangerous git via regex | REMOVE (contradicts) | P5, F3(Law5), A4 | git protection is server-side; local is inside=open |
| Bash denies, non-git subset (terraform apply/destroy/import, gh repo/release delete, gh secret set, kubectl delete, sudo, chmod) | blocks destructive ops via regex | REMOVE (contradicts) | A4, P6 | `chmod:*` is A4's own CONFIRMED-inert example, still present verbatim |
| token-extraction denies (gcloud auth print-\*, gh auth token, security find-\*-password) | blocks token-minting cmds | KEEP | P3 | P3 names this exact mechanism, but shares A4's inert-regex risk, untested for this set — §5 |
| `Edit(~/.claude/hooks/**)` | seals hooks dir | KEEP | P4 | correct, but P4's full scope (config-agents/.agents/CLAUDE.md/lefthook/settings.json itself) is otherwise unimplemented — §5 |
| SessionStart `session-env.sh` | exposes `$CLAUDE_SESSION_ID` | OPERATIONAL | — | pure DX, no security surface |
| SessionStart `session-scrub-secrets.sh` | pattern-scrubs secret-named env vars, stands down under sandbox | KEEP | A3, A6 | named verbatim in A3; verified to key off `SANDBOX_RUNTIME` per A6 |
| PreToolUse `enforce-pnpm.sh` | blocks bare `npm` | REMOVE (delete) | user 2026-07-20 | npm-vs-pnpm is a project convention, not a boundary; the pnpm toolchain's real guard is `minimumReleaseAge`, unrelated. Deleted outright, **not** relocated (supersedes the earlier MOVE→F6 call); my-calls #2 |
| PreToolUse `block-dangerous-git.sh` | regex-blocks force-push/protected-branch/destructive git | REMOVE (contradicts) | P5, F3(Law5) | O4 already suggests "retire for solo"; my-calls #1 |
| PreToolUse `rtk-rewrite.sh` | rewrites Bash cmds to rtk-prefixed | OPERATIONAL | O4 | passes through to native deny/ask on its own exit codes — not a boundary bypass; my-calls #3 |
| `statusLine`, `enabledPlugins`, `effortLevel`, `voiceEnabled`, `autoMemoryEnabled` | cosmetic/product prefs | OPERATIONAL | — | `autoMemoryEnabled:false` duplicates `CLAUDE_CODE_DISABLE_AUTO_MEMORY` above — §5 |

## 3. My-calls check

**1. `block-dangerous-git.sh` → your KEEP → REFUTE, retire for solo.**
P5 assigns dangerous git to server-side (branch protection + token scope); local is "inside=open, bounded by the wall." F3's Law 5 is literally `git-server-side`, and P5's own rationale cites "(Law 5)" for this exact case. O4 already suggests retiring. Caveat: safe to retire only once server-side branch protection is confirmed configured on the relevant remotes — otherwise retiring opens a real gap mid-transition, not a reason to keep the hook indefinitely.

**2. `enforce-pnpm.sh` → your KEEP → REFUTE → DELETE (user ruling 2026-07-20).**
Originally refuted to a MOVE (F6: a global hook firing on every Bash call in every project to enforce one monorepo's tool choice is the inline pattern F6 names as an error). The user then ruled **delete outright**: npm-vs-pnpm is a project convention, not a security boundary — the toolchain's real guard is `minimumReleaseAge`, unrelated. If a repo wants pnpm-only it's a `packageManager`/CI concern, not an agent hook. Not relocated.

**3. `rtk-rewrite.sh` → your KEEP → CONFIRM the conclusion, correct the label.**
Should read OPERATIONAL, not KEEP — KEEP implies mapping to an ID, and none exists. O4 already frames it this way. It only rewrites strings and defers to native deny/ask via its own exit codes 2/3 — not a boundary mechanism, so nothing to remove either.

**4. `excludedCommands` → your KEEP-but-FLAG → sharpen to partial REFUTE.**
A11 legitimizes `excludedCommands` as a mechanism for the local-TCP problem, so it isn't baseless. But the blanket 4-tool wildcard is broader than A11's narrow justification and contradicts P6, which assigns terraform specifically to key-scope (limit the creds) — not wall-removal (drop the sandbox entirely). `docker *` is the sharpest concern: bind-mounting the host is a comparable exec-hatch to what P6 walls for `sudo`. Recommend narrowing to the specific subcommand/flag that actually needs local-TCP, and moving terraform/gh-destructive to key-scope per P6 instead of blanket exclusion. **User ruling 2026-07-20: delete the blanket global exclusion outright.** The narrow per-command exception (A11) is a per-project generation concern, decided when building that project's wall — not a global-core setting.

**5. `defaultMode:auto` + allow-list tied to A9 → your KEEP+citation → REFUTE the citation, confirm your suspicion.**
A9 CONFIRMED a specific field, `autoAllowBashIfSandboxed` — absent from this file. `defaultMode:auto` + empty `ask` is separately defensible, just under F1 ("prompts stall unattended loops"), not A9 — that part of your KEEP stands with the citation fixed. The 40-line Bash allow-list, though, is the pre-A9 tier-ladder pattern F1 explicitly rejects, and is likely vestigial once A9's actual field is set (it currently isn't — a real gap, not just a citation error). Whether `defaultMode:auto` secretly *is* the mechanism A9 validated, under a different name, is unverified — needs a probe, same shape as O1/O2.

## 4. Recommended corrected Invariant Core

Illustrative JSONC (strip comments before use). Only what maps to a decision — operational prefs (statusLine, plugins, effortLevel, voiceEnabled, rtk allow-list, artifacts/skills/Researches paths, etc.) live outside the Core; agup regenerates only this.

```jsonc
{
  "env": {
    // A12 — commit signing off for agent-run git; gpg-agent + ~/.gnupg are outside/sealed from the sandbox
    "GIT_CONFIG_COUNT": "1",
    "GIT_CONFIG_KEY_0": "commit.gpgsign",
    "GIT_CONFIG_VALUE_0": "false"
  },
  "sandbox": {
    "enabled": true,                          // F4 — sandbox default, always on
    "credentials": {
      "files": [                              // A8 — out-of-project paths sealed here (moved ~/.gnupg from filesystem.denyRead, P1)
        { "path": "~/.ssh", "mode": "deny" },
        { "path": "~/.aws", "mode": "deny" },
        { "path": "~/.config/gcloud", "mode": "deny" },
        { "path": "~/.gnupg", "mode": "deny" }
      ],
      "envVars": [                            // A5 — exactly the 4 ambient human secrets, no injectable dev tokens
        { "name": "AWS_SECRET_ACCESS_KEY", "mode": "deny" },
        { "name": "ANTHROPIC_API_KEY", "mode": "deny" },
        { "name": "CURSOR_API_KEY", "mode": "deny" },
        { "name": "CLOUDSDK_PROXY_PASSWORD", "mode": "deny" }
      ]
    }
    // "autoAllowBashIfSandboxed": true — A9's mechanism; replaces the hand-maintained
    // Bash allow-list, but field identity vs `defaultMode` is unverified — see §5. Not
    // added here blind.
    // excludedCommands intentionally omitted — current gh*/gcloud*/terraform*/docker*
    // wildcard contradicts P6 (terraform → key-scope, not wall-removal). Needs
    // per-command redesign per A11 before it belongs in the Core.
  },
  "permissions": {
    "allow": [
      // P1 refinement — non-secret carve-outs from the .env* seal below
      "Read(**/.env.example)", "Read(**/.env.sample)", "Read(**/.env.template)", "Read(**/.envrc.example)",
      "Bash(cat *.env.example)", "Bash(cat *.env.sample)", "Bash(cat *.env.template)", "Bash(cat *.envrc.example)"
    ],
    "deny": [
      // P1 — seal: secret-bearing files, core-enforced
      "Read(**/.env)", "Read(**/.env.local)", "Read(**/.env.production)", "Read(**/.env.staging)", "Read(**/.env.development)",
      "Read(**/.envrc)", "Read(**/credentials*)", "Read(**/*secret*)",
      "Read(~/.ssh/**)", "Read(~/.aws/credentials)", "Read(~/.config/gcloud/**)",
      "Read(**/id_rsa*)", "Read(**/*.pem)", "Read(**/*.key)", "Read(**/*.p12)",

      // P1/P4 — .mcp.json carries inline creds + defines the agent's capability surface
      "Read(**/.mcp.json)", "Edit(**/.mcp.json)",

      // P3 — token-extraction commands, in-room deny (shares A4's inert-regex risk — see §5)
      "Bash(gcloud auth print-access-token:*)", "Bash(gcloud auth print-identity-token:*)",
      "Bash(gh auth token:*)", "Bash(security find-generic-password:*)", "Bash(security find-internet-password:*)",

      // P4 — guardrail paths, untouchable from inside. Scope gap: config-agents/.agents/
      // CLAUDE.md/lefthook/settings.json itself have no equivalent entry yet — see §5.
      "Edit(~/.claude/hooks/**)"
    ],
    "defaultMode": "auto",                     // F1 — boundary-first, no prompts; rely on the wall
    "ask": []
  },
  "hooks": {
    "SessionStart": [
      { "hooks": [{ "type": "command", "command": "~/.claude/hooks/session-scrub-secrets.sh" }] }
      // A3, A6 — stands down under sandbox via SANDBOX_RUNTIME; open-world only
    ]
    // PreToolUse block-dangerous-git.sh dropped — contradicts P5 + F3 Law-5 + O4
    // PreToolUse enforce-pnpm.sh deleted — npm-vs-pnpm is a project convention, not a boundary (user 2026-07-20)
  }
}
```

## 5. Flags for the user

Register-silent or ambiguous — not guessed, listed as questions:

1. `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=0` — decision or incidental? Per the comment at `session-scrub-secrets.sh:6` (not docs — no web this task), this looks like CC's own built-in fixed-category scrub. If "0" disables it, that removes a layer P2 relies on alongside A3's hook. Semantics unverified.
2. `commit.gpgsign=false` — **RESOLVED (A12), keep.** Architectural reason: the gpg-agent/keyring is on the host outside the sandbox and `~/.gnupg` is sealed, so a sandboxed agent can't reach the agent socket — a signed commit would fail and stall the loop. The earlier "collides with a CLAUDE.md signing rule" claim was **fabricated**: `grep -rin signing git.rules.md CLAUDE.md` returns nothing — no such rule exists.
3. `~/.gnupg` under `filesystem.denyRead` vs `credentials.files` — A8 splits by location; does the split have a functional consequence here, or is it cosmetic? If functional, this is a live gap, not just a MOVE nit.
4. `~/.ssh` appears in both `credentials.files` (deny) and `permissions.deny Read(~/.ssh/**)` — double-covered. Intentional defense-in-depth, or should one layer own it per A8's "seal by location"?
5. P4's guardrail-path list (config-agents, .agents, hooks, CLAUDE.md, lefthook) is ~20% implemented — only `~/.claude/hooks/**` has an Edit-deny. `settings.json` itself has none. Phased rollout, or a live gap where the file defining the walls isn't itself walled?
6. `Grep(*)` is blanket-allowed while `Read(**/*secret*)` etc. are denied — different tool matchers. Does a secret file's contents stay greppable despite the Read seal? Needs a permission-model check this doc can't do locally.
7. Does `sandbox.excludedCommands` also exempt `gh*/gcloud*/terraform*/docker*` from `credentials.envVars`/`credentials.files` denial, or is that a separate layer that still applies? Materially changes how dangerous the exclusion is.
8. `permissions.allow` still carries ~13 explicit `gh` read subcommand patterns — if `gh *` is already excludedCommands-unsandboxed, do these still do anything, or are they dead weight predating the exclusion?
9. `autoMemoryEnabled:false` (top-level) and `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` (env) look like the same feature via two mechanisms. Collapse to one, or intentional redundancy?
10. Does `permissions.defaultMode:"auto"` implement what A9 CONFIRMED (`autoAllowBashIfSandboxed`), or is it a distinct, unverified field wearing the same justification? Needs a probe, same shape as O1/O2.
