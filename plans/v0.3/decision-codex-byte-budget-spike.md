---
attachment-of: plans/v0.3/epic-agup-v0-3-global-only.md
kind: decision-record
status: accepted
issue: https://github.com/snhasani/agup/issues/74
date: 2026-07-09
---

# Decision — Codex AGENTS.md truncation, verified against the installed CLI

Spike for #74. Question: is Codex's AGENTS.md truncation enforced per-file,
combined-chain, or not observed at the 32768-byte threshold the guardrail
assumes — and does it apply to the file agup actually writes?

## Verdict

Codex splits AGENTS.md into two classes with **different** truncation rules:

| Source | agup writes here? | 32768 truncation |
|---|---|---|
| Global `$CODEX_HOME/AGENTS.md` (default `~/.codex/AGENTS.md`) | **Yes** (`adapter.ts:79`) | **Exempt** — included whole, verified to 512 KB |
| Project/workspace AGENTS.md chain (cwd → git/workspace root) | No | **Combined-chain**, capped at 32768 B total |

Two load-bearing consequences for the guardrail:

1. **The file agup manages is exempt.** agup composes the global
   `~/.codex/AGENTS.md`. Codex feeds that file to the model in full — a
   40 KB / 128 KB / 512 KB global AGENTS.md is delivered uncut. The existing
   `CODEX_FILE_BUDGET_BYTES` warning fires at 29491 B against a file Codex will
   **not** truncate at 32768. It is a false alarm.
2. **Where 32768 *does* bite, it is combined-chain, not per-file.** For
   project-level AGENTS.md, Codex concatenates every file discovered walking cwd
   up to the git/workspace root, then truncates the concatenation at 32768 B
   total. The code comment's "per-file" claim is wrong for this class too. agup
   never writes project-level AGENTS.md (v0.3 is global-only), so this rule does
   not touch agup's output today.

Answer to the AC in the issue's own terms: at the 32768 threshold, truncation is
**not observed** on the file agup produces; the threshold is real only for the
**combined** project-doc chain, which agup does not emit.

## Evidence — reproducible

Installed CLI: `codex-cli 0.142.5` (`/opt/homebrew/bin/codex`). No account /
network needed. Probe is `codex debug prompt-input <prompt>`, which renders the
exact model-visible input (AGENTS.md content included) as JSON — it neither
calls the API nor requires auth. AGENTS.md content lands in a user message inside
a `<INSTRUCTIONS>…</INSTRUCTIONS>` block; a global file gets header
`# AGENTS.md instructions`, project files get `# AGENTS.md instructions for <dir>`
and are joined by a `--- project-doc ---` separator.

Method: build AGENTS.md of a known byte size with a distinct marker on the first
line and a distinct marker as the final bytes; run `codex debug prompt-input`;
extract the `<INSTRUCTIONS>` block; check which markers survived and its byte
length. Full scripts (`run_single.py`, `run_chain.py`) were run from a scratch
dir outside the repo; the calls below reproduce the core results standalone.

### 1. Global `~/.codex/AGENTS.md` — no 32768 cap

```sh
tmp=$(mktemp -d); proj=$(mktemp -d)
python3 -c "print('# HOME_HEAD\n'+'z'*39980+'\nHOME_TAIL')" > "$tmp/AGENTS.md"  # ~40 KB
cd "$proj"
CODEX_HOME="$tmp" codex debug prompt-input probe 2>/dev/null \
  | python3 -c "import json,sys,re;t=[c['text'] for it in json.load(sys.stdin) for c in it.get('content',[]) if '<INSTRUCTIONS>' in c.get('text','')][0];i=re.search(r'<INSTRUCTIONS>\n(.*)\n</INSTRUCTIONS>',t,re.S).group(1);print('bytes',len(i.encode()),'head',('HOME_HEAD' in i),'tail',('HOME_TAIL' in i))"
# -> bytes 39999 head True tail True   (full; tail survives)
```

Swept `home_size ∈ {30000, 32768, 40000, 65536, 131072, 262144, 524288}`:
instruction bytes tracked file size 1:1 and the tail marker survived every time.
No truncation up to 512 KB.

### 2. Single project (cwd) AGENTS.md — truncates at exactly 32768

Sweep of cwd-only AGENTS.md (no git repo → workspace root is cwd):

```
 file_bytes | instr_bytes | head | tail
      32768 |       32768 | True | True    <- fits exactly, tail survives
      32769 |       32768 | True | False   <- one byte over, tail cut
      40000 |       32768 | True | False
     262144 |       32768 | True | False
```

Boundary is exact: 32768 passes whole, 32769 loses its tail; head always
survives (truncation drops the end).

### 3. Global + project together — global exempt, project capped

```
   home    proj     sum |  merged | HOME_HEAD HOME_TAIL PROJ_HEAD PROJ_TAIL
  40000   20000   60000 |   60022 | Y Y Y Y   both under/at limits, all survive
  20000   40000   60000 |   52790 | Y Y Y n   home 20000 full + proj capped 32768
  40000   40000   80000 |   72790 | Y Y Y n   home 40000 FULL + proj capped 32768
  32769   10000   42769 |   42791 | Y Y Y Y   home 32769 (>32768) FULL
```

`merged = home_bytes + 22 (separator) + min(proj_bytes, 32768)`. The home file
exceeding 32768 (rows 3, 4) is delivered whole — proving the cap is not
per-file; it targets the project portion only.

### 4. Nested project chain in a git repo — combined-chain cap

```sh
d=$(mktemp -d); mkdir -p "$d/sub"; (cd "$d" && git init -q)
python3 -c "print('# ROOT_HEAD\n'+'r'*39980+'\nROOT_TAIL')" > "$d/AGENTS.md"      # 40 KB
python3 -c "print('# SUB_HEAD\n'+'s'*39980+'\nSUB_TAIL')"  > "$d/sub/AGENTS.md"  # 40 KB
cd "$d/sub" && CODEX_HOME=$(mktemp -d) codex debug prompt-input probe 2>/dev/null | ...
# merged_instr_bytes = 32768 ; ROOT_HEAD True, ROOT_TAIL False, SUB_HEAD False, SUB_TAIL False
```

Root + sub are concatenated (root first) and the *combined* result is cut at
32768 — the cut lands inside the root doc before the sub doc is even reached.
Confirmed again with home + root + sub (each ~25 KB): home whole (head+tail),
combined project portion capped at 32768 (root whole, sub head in, sub tail cut).

## Follow-up needed — yes (separate story, NOT done here)

Per the issue's out-of-scope, no constant/logic/test was changed. A follow-up
story should reconcile `src/lib/codex-warnings.ts` with this evidence:

- **The truncation warning targets the wrong file.** It checks the composed
  global `~/.codex/AGENTS.md`, which Codex does not truncate at 32768. The story
  should remove or repurpose the `CODEX_FILE_BUDGET_BYTES` / `CODEX_BUDGET_WARN_BYTES`
  truncation warning for the global file. If a size guardrail is still wanted, it
  should be reframed as a *context-budget* advisory (large global instructions
  consume the model window), not a *silent-truncation* warning — a different
  rationale with a different, non-32768 threshold.
- **Correct the source comment** (`codex-warnings.ts:4-6`): the "per-file … past
  this per-file budget, verified against the installed Codex build" claim is
  inaccurate on both counts — the global file is exempt, and the 32768 cap that
  exists is combined-chain over project docs, which agup does not emit.
- **Tests** (`tests/lib/sync-warnings.test.ts:62-91`) pin 32768/29491 truncation
  semantics for the composed global file and must be rewritten alongside the
  logic change, since the premise they encode is refuted.

Scope note: while agup stays global-only (v0.3), no user-facing truncation can
occur from agup's output, so this is a correctness/false-positive fix, not a data
loss risk.

## Reproduction environment

- `codex-cli 0.142.5`, macOS (Darwin 24.6.0), 2026-07-09.
- Probe is pure `codex debug prompt-input` — offline, no auth — re-runnable
  against any Codex build to re-verify or detect a behavior change on upgrade.
