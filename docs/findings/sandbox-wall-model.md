---
status: reference
date: 2026-07-19
scope: findings from the agup-scaffolding spike (Phase 0), proven on Claude Code
sources: .tmp/agup-scaffolding/ (throwaway spike dir); ADR 0001/0002; Researches/26-07-19-localhost-across-sandbox-boundary.md
---

# The sandbox wall model — what we proved

The plan for agup is: **put the agent in a locked room, and let the locks do the work.** This is the
reference for what that model is and what actually held when tested. Enforcement here was proven on
**Claude Code** (the first runtime); cross-tool notes are marked as such and were not tested.

Every claim below points at its evidence. **Verified** = we ran it and read the ground truth.
**From docs** = official docs, not tested here. **Open** = seen once, not yet reconciled.

---

## 1. The model, in one paragraph

The agent always runs **in a sandbox** (the default, every tool). The sandbox is not a toy copy — it holds
real state and real credentials. On top of the sandbox sit three locks, and the job's context decides how
tight each one is:

- **Files** — the agent can only change folders you list. Everything else is read-only or invisible.
- **Network** — the agent can only reach hosts you list. Everything else is refused at the door.
- **Credentials** — every secret is denied by default. A secret the job needs is placed **masked**: the
  agent's process only ever sees a fake value; the real one is swapped in *only* for the exact host it
  belongs to.

Inside the room, allowed work just runs — no approval pop-ups. The same room is used whether a human is
watching or the run is fully automated; the only difference is that an automated run can't be asked
anything. (Design rationale: `docs/adr/0001-boundary-first-not-tier-ladder.md`.)

---

## 2. The proven settings shape

This is the real settings file the spike ran, annotated. Read it top to bottom as a sentence:
*sandbox on · change only these folders · hide `.env` · reach only these hosts · seal the vault · hand
each secret over masked, real only at its pinned host.*

```jsonc
{
  "sandbox": {
    "enabled": true,                          // the room itself — on by default
    "filesystem": {
      "allowWrite": [ ".../target",           // folders the agent MAY change...
                      ".../allowed-extra" ],   // ...everything else is walled off by omission
      "denyRead":  [ "**/.env" ]              // secret files stay unreadable even inside a writable folder
    },
    "network": {
      "tlsTerminate": {},                     // empty — the mask works inside strict TLS, no MITM entry needed
      "allowedDomains": [ "api.github.com",   // the ONLY hosts reachable...
                          "registry.npmjs.org",
                          "*.github.com" ]     // ...every other host → refused (proxy 403)
    },
    "credentials": {
      "files":   [ { "path": ".../vault", "mode": "deny" } ],   // seal the secrets vault (out-of-project)
      "envVars": [
        { "name": "GITHUB_TOKEN", "mode": "mask",
          "injectHosts": [ "api.github.com" ] }                 // masked everywhere; real value ONLY at GitHub
      ]
    }
  },
  "permissions": {
    "allow": [ "Bash(*)", "Read(*)", "Write(*)", "Edit(*)" ],
    "defaultMode": "acceptEdits"
  }
}
```

Notes that matter for building agup:

- **The walls are the protection — not the `permissions` list.** Under the sandbox, `Bash(...)` deny rules
  are unreliable (a globally-denied `chmod` still ran — RESULTS.md, cell E5). Put every real protection in a
  wall (files / network / credentials), never in a command-name deny. *(Verified E5; the merge-vs-replace
  question behind it is still Open — adaptations.md A4.)*
- **A secret's name can't override a deny.** Merge is a union and **deny wins** — a project can't un-deny a
  name the global core denies. So the global core must NOT blanket-deny the dev-toolchain tokens it wants to
  inject. *(Verified — adaptations.md A5.)*
- **`injectHosts` is per-secret.** The real value only ever appears at the listed host; anywhere else the
  agent (and any other host) sees the fake sentinel.

---

## 3. Coverage — what's proven

| Case | Result | Evidence |
|---|---|---|
| Limit which folders the agent can change | ✅ Verified — allowed folders write, omitted folder denied | RESULTS.md E1 |
| Limit which hosts the agent can reach | ✅ Verified — listed host 200, unlisted host 403 | RESULTS.md E2 |
| `.env` unreadable inside a writable folder | ✅ Verified — `cat` and Read both denied | RESULTS.md E3 |
| Inject one secret masked (throwaway value) | ✅ Verified — fake in-process, real only at pinned host | RESULTS.md E4 / RESULTS-K.md K1 |
| Inject a **real** secret masked | ✅ Verified — real GitHub token → `api.github.com/user` **200 as `snhasani`**; process only ever held the fake value; a second allowed host saw only the fake | RESULTS-K3b.md |
| Boot-time secret, then stripped before the agent runs (`setup` mode) | ✅ Verified — boot step had the real key; agent session had it unset | RESULTS-K2.md |
| Secrets from a file + a safe names-only list | ✅ Verified — value pulled from the vault file, never pre-exported | RESULTS-K3.md |
| No approval pop-up inside the sandbox | ✅ Verified — contained write ran unprompted with sandbox on; the **same** action needed approval with sandbox off | RESULTS-H.md (H1 vs H0) |
| Same walls for human vs automated | ✅ Verified — the door (network wall) refused the boundary call in every case | RESULTS-H.md |
| Reach a browser dev server on localhost | ✅ Verified — the host browser tool reached it (`GET 200`) | RESULTS-S-MCP.md (access log) |
| Reach localhost from a plain command | ❌ **Blocked on Claude Code** — see Limitations | RESULTS-S-MCP.md + issue #28018 |

**Bottom line:** the core bet held. The three locks merge onto the global floor and stay shut; a masked
**real** key works end to end in a solo automated run. The only genuine gap is reaching localhost from a
command.

---

## 4. Limitations (the honest part)

1. **The agent can't reach a localhost dev server from a plain command.** A command inside the sandbox
   cannot open your machine's own `localhost` / `127.0.0.1`. It's blocked below the settings — at the
   operating-system layer — so **listing `localhost` in `allowedDomains` does nothing.** This is a known,
   still-open Claude Code bug: **anthropics/claude-code #28018**.
   - *Evidence, and a caveat on it:* the clean proof is the **server-side access log** — the same server saw
     **0 hits** from the sandboxed command and a **200** from the host browser tool
     (RESULTS-S-MCP.md). The earlier command-only cells (RESULTS-S.md, S1a/S1b) are **corroboration only**:
     a `$TMPDIR` write failure (see #4 below) cascaded into empty results there, so they can't stand as
     primary proof on their own. The access log and the docs are what carry the claim.
   - **Workaround that works today:** browser / HTTP checks go through the **host browser tool**
     (Playwright MCP), which runs *outside* the command sandbox. Proven: the browser reached the server, the
     command got nothing. So UI testing is fine.
   - **For DB / API-from-a-command cases:** run the service in the **same box** as the agent (dev container
     / same isolation boundary), or expose it over a **unix socket** and allow that socket, or let one
     specific client command run outside the sandbox. *(These are from docs — adaptations.md A11 — not all
     tested here.)*
   - **`host.docker.internal` is NOT a bridge on Claude Code** — the browser tool got "Could not connect."
     *(Verified — RESULTS-S-MCP.md.)*

2. **There is no "just open port 3000" setting on Claude Code.** That opt-in ("this local IP/port is open")
   is a **Codex** feature, not a Claude Code one. On Claude Code you solve localhost by *where things run*
   (topology), not by a settings line. *(From docs — adaptations.md A11 cross-tool note.)*

3. **Command-name deny rules are inert under the sandbox** (see §2). Don't rely on them for safety.
   *(Verified E5.)*

4. **One unexplained thing — `$TMPDIR` writes failing.** In our headless runs, writing a temp file to
   `$TMPDIR` failed with "Operation not permitted" — which **contradicts the official docs**, which say the
   session temp dir is writable by default. Not yet reconciled; **do not treat as a requirement** until
   reproduced with a minimal probe. *(Open — adaptations.md A10.)*

---

## 5. Cross-tool note (from docs, not tested here)

The localhost story is the one place the tools differ. Everything else (the three locks) is the same idea
across tools; only the translation differs.

| Tool | Reach a localhost service from a command? |
|---|---|
| **Claude Code** | No direct setting (#28018). Solve by topology (same box) or via the host browser tool. |
| **Codex** | Yes — an explicit opt-in: turn on network, then allow-list the exact local IP / `localhost`. |
| **Cursor** | Same shape as Claude Code — run the service *inside* the sandbox; raw localhost from a command is a known bug; the Docker template routes via a host proxy. |

For agup, the per-tool translator must **name the degradation**: Codex → a local-IP allow rule;
Claude Code / Cursor → topology. *(Source: adaptations.md A11 cross-tool + topology section.)*

---

## 6. Evidence index

The raw spike lives in a **throwaway dir** (`.tmp/agup-scaffolding/`) that may be wiped — this doc is
written to stand on its own without it. Durable homes are marked ✔.

**Raw spike (may be wiped):**
- Proven settings artifact — `.tmp/agup-scaffolding/spike/target/.agents/claude.settings.json`
- Files / network / `.env` / mask (E0–E5) — `.tmp/agup-scaffolding/spike/RESULTS.md`
- Credentials track (K1–K3) — `.tmp/agup-scaffolding/spike/RESULTS-K.md`, `RESULTS-K2.md`, `RESULTS-K3.md`
- **Real GitHub-token auth** — `.tmp/agup-scaffolding/spike/RESULTS-K3b.md`
- Human-in-the-loop (H) — `.tmp/agup-scaffolding/spike/RESULTS-H.md`
- Services — `.tmp/agup-scaffolding/spike/RESULTS-S.md`, `RESULTS-S-MCP.md`
- **Ground-truth access log** (the load-bearing services proof) — `.tmp/agup-scaffolding/spike/.s-artifacts/svc-access.log`
- Full method + why each cell is designed the way it is — `experiments-K.md`, `experiments-H.md`, `experiments-S.md`
- Every "this must change" as an action — `.tmp/agup-scaffolding/adaptations.md` (register A1–A11)
- The lean use-case model — `.tmp/agup-scaffolding/use-cases.md`

**Durable ✔:**
- ✔ Design decision behind the model — `docs/adr/0001-boundary-first-not-tier-ladder.md`
- ✔ Delivery scope — `docs/adr/0002-template-feature-library-and-launch-scope-delivery.md`
- ✔ The plan (roadmap + laws) — `plans/26-07-19-boundary-first-rooms.md`
- ✔ Long-form writeup of the localhost finding — `~/Researches/26-07-19-localhost-across-sandbox-boundary.md`
