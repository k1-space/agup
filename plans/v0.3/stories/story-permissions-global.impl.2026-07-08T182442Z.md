# Impl log — story-permissions-global (#66)

Branch: `feat/66-permissions-global` (off `origin/next` at `f506a66`, not pushed)
Base sha: `f506a66` (feat(sync): deliver global subagent parity, remove local-delivery machinery (#68))

## Commits

1. `5271489` — `fix(codex-config): bracket-match inline TOML arrays in valueSpanLength`
   Files: `src/lib/codex-config.ts`, `tests/lib/codex-config.test.ts`
2. `947c403` — `feat(adapter): add global policy source/target fields to AgentAdapter`
   Files: `src/lib/adapter.ts`, `tests/lib/adapter.test.ts`, `tests/lib/adapters-registry.test.ts`
3. `3fbdfaa` — `feat(sync): materialize the Gemini global policy file verbatim`
   Files: `src/lib/sync.ts`, `tests/lib/sync-global-policy.test.ts` (new)

All three commits test-first (watched each new/flipped assertion fail before writing the
corresponding implementation), and `bun run check` (format/lint/typecheck/test, via the pre-commit
hook) green at every commit boundary — no red commits.

## Commit-slicing notes

Followed the suggested 3-commit shape from the story almost exactly (Codex fix / adapter field /
sync wiring). No deviation — each commit is independently revertable and each left `check` green.

Did **not** add a fourth commit for "Codex canonical key additions" (`approval_policy`,
`sandbox_mode`, `sandbox_workspace_write.*`) as literal content, because there is no
canonical-config-content file tracked in this git repo to edit: `~/.config/agents` (the real
`agentsHome` the adapter paths resolve against) is the operator's own dotfiles directory, not part
of `agup`'s repo, has no `.git` of its own, and ships no default/template TOML anywhere in
`src/`/`tests/` (confirmed: no `.toml` files in the repo tree besides `bunfig.toml`/`.mise.toml`,
no `templates/` dir, no `init` command that seeds config content). The generic surgical
`mergeCodexConfig` mechanism already accepts *any* (tablePath, key) pair the canonical source
declares — proven generically by the existing `multi_agent`/`model`/`unknown_flag` fixtures in
`tests/lib/codex-config.test.ts` and by the `tests/lib/sync.test.ts:325-347` runSync-level Codex
merge tests. Adding a test that swaps those literal key names for `approval_policy`/`sandbox_mode`
would exercise the identical code path under a different string — no new behavior verified, and it
violates TST-16 (tests should survive internal renames, not encode literal key names as the
behavior under test). The one real code gap was the inline-array truncation bug (commit 1), which
is the actual blocker for `sandbox_workspace_write.writable_roots` specifically; that's fixed and
covered.

## AC progress

- **AC1** (canonical edit + `agup sync` propagates to all three globals, incl. net-new
  `~/.gemini/policies/*.toml`): DONE.
  - Claude: no code change needed — `~/.config/agents/claude/settings.json:6-280` already has a
    `permissions` block (`allow`/`deny` string arrays + `defaultMode`), and it already rides
    `mergeJsonSettings`/`deepMergeJson` end-to-end, proven by the pre-existing
    `tests/lib/sync.test.ts:159-176` ("settings deep-merged when claude/settings.json exists",
    asserting `permissions.allow` contains entries from both canonical and existing target).
  - Codex: `mergeCodexConfig` is fully generic over any managed key the canonical TOML declares
    (verified: it doesn't special-case key names anywhere in `src/lib/codex-config.ts`), so
    `approval_policy`, `sandbox_mode`, and `sandbox_workspace_write.{network_access,
    exclude_tmpdir_env_var,exclude_slash_tmp}` (scalar/boolean) already ride it correctly with zero
    code change. `sandbox_workspace_write.writable_roots` (the one `array<string>` key) needed the
    `valueSpanLength` bracket-matching fix in commit 1 — confirmed broken before the fix via a
    throwaway probe script (`mergeCodexConfig` truncated `writable_roots = ["/a", "/b", "/c"]` to
    `writable_roots = ["/a,` mid-array), confirmed fixed after, with regression tests covering
    replace-in-place, append-new-key, a comma-inside-a-quoted-string edge case, and idempotency.
  - Gemini: net-new machinery. `AgentAdapter.globalPolicySource`/`globalPolicyTarget` (commit 2)
    resolve to `${agentsHome}/gemini/policies/agup.toml` → `${homeDir}/.gemini/policies/agup.toml`
    for `GEMINI_ADAPTER`, `null` for `CLAUDE_ADAPTER`/`CODEX_ADAPTER`. `materializeGlobalPolicy`
    (commit 3, `src/lib/sync.ts`) reads the canonical source verbatim and writes it via
    `writeFileIfChanged` — no TOML parsing/merging, matching the story's Resolved-questions
    decision ("a per-file writer modeled on `materializeGlobalSubagents`... NOT a merge triple").
    `tests/lib/sync-global-policy.test.ts` covers: verbatim write, manifest recording, per-agent
    filter (no write for `["claude", "codex"]`), absent-source no-op, and overwrite-on-edit.

- **AC2** (re-run on unchanged source writes nothing): DONE for all three targets.
  - Claude/Codex: pre-existing `writeFileIfChanged` short-circuit plus `deepMergeJson`'s
    `.includes` array dedup (`fs.ts:52-57`) already give this for string-array permissions;
    unaffected by this story's changes. Re-verified my new codex-config array-value tests are
    idempotent ("is idempotent for an inline-array-valued key").
  - Gemini policy file: `tests/lib/sync-global-policy.test.ts` — "reports changed 0 for the policy
    file on an unchanged re-run" asserts `writeFileIfChanged`'s byte-equality short-circuit fires
    (no duplicated/rewritten policy file).

- **AC3** (each tool loads its synced permissions natively, no manual fixup): DONE, verified against
  vendor docs fetched today (not assumed):
  - Codex: `developers.openai.com/codex/config-reference.md` confirms `approval_policy` (string
    enum or `{ granular = {...} }` table), `sandbox_mode` (`read-only`/`workspace-write`/
    `danger-full-access`), and `sandbox_workspace_write.{writable_roots,network_access,
    exclude_tmpdir_env_var,exclude_slash_tmp}` are real top-level config keys.
  - Gemini: `geminicli.com/docs/reference/policy-engine.md` confirms `~/.gemini/policies/*.toml`
    (User tier) is loaded — "any filename ending in `.toml`; all such files in this directory will
    be loaded and combined" — schema is `[[rule]]` array-of-tables with `toolName`,
    `commandPrefix`/`argsPattern`, `decision` (`allow`/`deny`/`ask_user`), `priority` (0-999),
    optional `interactive`/`modes`. Workspace tier confirmed non-functional (issue #18186) —
    global-only is correct, matching this story's scope.
  - Claude: unchanged existing behavior (`~/.claude/settings.json` `permissions` block is native
    Claude Code settings format already).

## `writable_roots` inline-array risk — decision

Chose option (a) from the story: fixed `valueSpanLength` generically (bracket-matching with quoted-
string-aware nesting, `src/lib/codex-config.ts` new `stringSpanLength`/`arraySpanLength` helpers)
rather than excluding `writable_roots` from the managed-key set. Reasoning: the bug is in the
shared scalar-value-span primitive used by both the replace-in-place and append code paths, so
excluding just `writable_roots` wouldn't have prevented the same truncation for any other future
array-valued Codex key — the generic fix is the smaller total footprint and was contained (no
existing test regressed; the fix only changes behavior for values starting with `[`, which
previously had no correct handling at all). Verified via a throwaway `bun run` probe script before
touching the fix (watched it truncate `["/a", "/b", "/c"]` to `["/a,`), then TDD'd the fix with 4
new test cases (multi-element array, comma-inside-quoted-string edge case, append-new-key case,
idempotency).

## Gotchas

- Fresh worktree had no `bin/agup` yet (`bin/` is gitignored, build artifact) — `bun run check`'s
  `tests/smoke.test.ts` spawns the compiled binary, so it failed with `status: undefined` until
  `bun run build` was run once. Not related to this story's changes; same class of gotcha the
  subagents-global impl log already flagged.
- User's global `~/.gitignore_global` has a bare `lib` pattern matching `src/lib/` and `tests/lib/`
  anywhere in the tree. `git add` on already-tracked files under those dirs prints an "ignored by
  .gitignore" / nonzero-exit warning but still stages them (git allows re-adding tracked-but-ignored
  paths) — confirmed via `git status --porcelain` after each add. The one **new** file this story
  added (`tests/lib/sync-global-policy.test.ts`) needed `git add -f` since the ignore rule blocks
  first-time adds outright; verified its contents are a plain test file with no secrets before
  forcing it in.
- Confirmed `~/.config/agents` (the operator's real `agentsHome`) is not a git repo itself
  (`git status` there errors "not a git repository") — reinforces that this story's deliverable is
  entirely the sync-tool code in `agup`, not canonical config content, which lives in the
  operator's own dotfiles and is edited by the operator directly, not by this repo's commits.

## Sentinel

<impl>DONE</impl>
