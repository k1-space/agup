# CODE_STANDARDS.md

Reviewer rubric. Imperative. Cite rule IDs in review comments (e.g., `MOD-1`, `TST-2`).

Mechanically enforced (tsc, oxlint, oxc-formatter, bun test via `bun run check` + lefthook). Not restated here. Reviewer assumes those pass; focuses on what tools can't catch.

## MOD — Module design

- **MOD-1.** Deep modules over shallow. Small public surface, rich implementation. Flag modules whose `export` count rivals their internal line count.
- **MOD-2.** Hide filesystem paths, raw buffers, DB rows, external SDK types behind module boundaries. Return domain types.
- **MOD-3.** Pass dependencies in; do not construct them internally. `new StripeClient()` inside a function is a flag. Accept `paymentClient` as arg.
- **MOD-4.** Return results; avoid side effects on inputs. `applyDiscount(cart)` mutating cart is a flag. Prefer `calculateDiscount(cart) → Discount`.
- **MOD-5.** No premature abstraction. Three similar lines > factored helper. Single-caller helpers, single-impl interfaces, and one-line wrapper functions are flags.
- **MOD-6.** One responsibility per module. A module owning filesystem CRUD + git commits + rendering is a flag.
- **MOD-7.** Functions take cwd/config explicitly. No reliance on `process.cwd()` or module-scope globals. Testable against temp dirs.

Reference: `~/Logbook/tmp/skills/tdd/deep-modules.md`, `interface-design.md`.

## TST — Tests

See [.claude/standards/tests.md](.claude/standards/tests.md) — golden rule, structure, assertions, mocks & boundaries, setup & teardown, workflow, process. TST-1..22 rule IDs are defined there.

## ERR — Errors

- **ERR-1.** Throw typed errors (named error classes). No bare `throw new Error("…")` at module boundaries.
- **ERR-2.** Do not swallow errors. Empty `catch {}`, catch-log-continue, and `.catch(() => undefined)` are flags.
- **ERR-3.** Catch at the outer CLI layer; map to exit codes + human messages there. Inner modules throw and let it propagate.
- **ERR-4.** No defensive checks for impossible states. If TS types say a value is `X`, don't `if (typeof x !== 'x') throw`.

## CMT — Comments

- **CMT-1.** Default: no comments. Code is the source of truth.
- **CMT-2.** Comments explain WHY only — a constraint, invariant, workaround for a specific bug, non-obvious trade-off. Never restate WHAT.
- **CMT-3.** No task-context comments. `// added for issue #42`, `// removed in v2` are flags — belongs in git.
- **CMT-4.** No JSDoc for self-describing APIs. A typed function signature with a good name needs no `@param`.

## GIT — Commits

- **GIT-1.** One logical change per commit. Flag: a commit touching module X internals + adding unrelated module Y.
- **GIT-2.** Conventional commit subject: `type(scope): subject`. Types: feat, fix, refactor, test, docs, chore.
- **GIT-3.** Commit body explains WHY, not WHAT. The diff shows WHAT.
- **GIT-4.** Never commit unrelated files. Staged changes match the commit subject or the commit is wrong.
- **GIT-5.** No `--no-verify`, `--amend` of pushed commits, or `Co-Authored-By` lines added to commits.

## STY — Style (the ones tools miss)

- **STY-1.** Names describe role, not type. `userList` is fine; `arr`, `tmp`, `data` are flags.
- **STY-2.** Prefer `type` aliases over `interface` unless declaration merging is genuinely needed.
- **STY-3.** No `any`, no `!` non-null assertions. Use narrowing or throw a typed error.
- **STY-4.** Fail fast at the entry: validate CLI args, throw typed error, exit nonzero. No silent defaults that mask bugs.
- **STY-5.** `async`/`await` end-to-end. No mixing `.then()` into an otherwise-`await` function.

## ANTI — Anti-patterns to hunt

Enumerate in review comments when seen.

- `// @ts-ignore` / `// @ts-expect-error` without a line comment explaining why.
- `try/catch` around a single function call whose failure mode is not handled meaningfully.
- Config objects with optional fields that are "actually required in practice."
- "Util" / "helper" / "common" modules. No clear domain = no clear home.
- Auto-retry loops at boundaries we don't control (hides flakes).
- Test assertions on implementation messages (`expect(msg).toMatch(/SELECT/)`), as opposed to observable outputs.
- Tests that call `console.log` in the hot path.
- Functions longer than a screen that can't be summarized in one sentence.
- Comment blocks that paraphrase the 3 lines below them.
- Code paths reachable only by tests (test-only branches in product code).

## How to review

1. Read the PR description. Identify the claim. If no testable claim, flag first.
2. Walk the diff. For each hunk, map concerns to rule IDs above.
3. Post line-anchored `gh pr review --comment` entries. Format: `[RULE-ID] <rule>. Suggestion: <minimal fix>.`
4. End with an overall verdict: `REQUEST_CHANGES` (anything flagged) or `APPROVE` (nothing flagged).
5. Be adversarial — your job is to find problems. "LGTM" with no findings is a flag *on you*.
