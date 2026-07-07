---
session: 9be35545-cdb3-449b-80d7-7ef660000717
skill: none (temp plan — execute in fresh session)
timestamp: 2026-07-07T08:15:00Z
purpose: close every v0.3 unknown by observed behavior before full PRD
consumes: 7ef660000717-prd-v0-3-direction.md
produces: plans/v0.3/<sid>-verification-report.md (verdict table)
---

# Verification plan — live-test agent surfaces (Claude / Codex / Gemini)

## Method

- Isolated sandbox: `mkdir /Users/k1/workspace/lab/agup-verify && git init`. Never touch real `~/.claude` `~/.codex` `~/.gemini` without backup-first (`cp -r` → `tmp/verify-backups/<tool>-<ts>`; restore in teardown).
- Isolation env per tool: Codex `CODEX_HOME=<sandbox>/.codex-home` (verified exists). Claude `CLAUDE_CONFIG_DIR` (verify it isolates rules/agents first — if not, backup-restore real home). Gemini: isolation mechanism unknown — tester's first task; else backup-restore.
- Headless probes: `claude -p`, `codex exec`, `gemini -p`. Record `--version` of each CLI in report header — verdicts are version-pinned.
- 3 subagents in parallel (claude-tester, codex-tester, gemini-tester), each owns its matrix section. Subagent toolset: Bash/Read/Write/Grep only — no web; all needed context is in this file + prd-direction file. Main session merges verdicts.
- Per test record: assumption | setup | probe | observed | verdict (confirmed/refuted/partial) | evidence snippet.

## Matrix — Claude (claude-tester)

- C1 **(H2, gates D6)** user-level `~/.claude/rules/*.md` with `globs:` — loads only in matching paths? Probe: rule w/ marker phrase + narrow glob; ask claude -p in matching vs non-matching dir whether marker known.
- C2 subagent `.md` in `.claude/agents/` with unknown frontmatter keys (`effort`, `codex-model`) — agent loads/ignored/rejected? (`claude agents list` or -p spawn probe)
- C3 `effort:` accepted values? `xhigh`? per-subagent effort honored? (#31536 says maybe unshipped)
- C4 subagent body actually injected as system prompt when spawned (#13627)? Marker-phrase echo test.
- C5 `@/abs/path` import chain from CLAUDE.md — still loads, no approval friction, nested imports depth?

## Matrix — Codex (codex-tester)

- X1 `$CODEX_HOME/AGENTS.override.md` present → does it shadow `AGENTS.md` (agup's symlink)? Marker test both files.
- X2 32 KiB `project_doc_max_bytes`: per-file or combined? Craft 30KiB root + 5KiB nested; probe which markers survive. Confirm silent truncation (no warning output).
- X3 `.codex/agents/*.toml`: loads? invocable headless? `model_reasoning_effort` enum (reject `xhigh` on non-supporting model?); misroute-to-skills repro (#18823)?
- X4 `project_doc_fallback_filenames` — set in config.toml, verify pickup order.
- X5 `config.toml`: does Codex rewrite it at runtime (merge hazard)? Comments preserved on tool restart? → informs D4 TOML decision.

## Matrix — Gemini (gemini-tester)

- G0 find isolation env/flag; else backup-restore protocol.
- G1 `.gemini/agents/*.md` (md+YAML): valid agent loads? UNKNOWN frontmatter key → rejected or ignored? invalid `tools`/`model` value → whole-agent reject (#473 repro)?
- G2 `@import` in GEMINI.md: relative + absolute? approval/security prompt friction vs Claude parity? (gates inline→reference switch)
- G3 `context.fileName` in `~/.gemini/settings.json` — applies at GLOBAL scope (reads `~/.gemini/AGENTS.md`)? 
- G4 does Gemini rewrite `settings.json` at runtime? (deep-merge safety for D4)
- G5 `name:` slug rule + field defaults sanity (`kind`, `temperature`, `max_turns`) — one valid maximal agent.

## Merge & output

Verdict table → `plans/v0.3/<sid>-verification-report.md`; each REFUTED row = PRD change; update prd-direction file decisions if D4/D6 premises break. Teardown: restore backups, `rm -rf agup-verify`.

## Unresolved

- Does `CLAUDE_CONFIG_DIR` isolate rules/agents discovery, or only settings? (claude-tester task 0)
- Gemini isolation mechanism? (G0)
- If C1 confirms path-scoping FIXED → is local-rules still wanted for uniformity, or does D6 shrink to subagents-only local? → user decision post-report.
