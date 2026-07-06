# agup — project context

Bun + TypeScript CLI. Composes one canonical agent-instruction tree (`$AGENTS_HOME`) into each tool's native config via a compose→cache→symlink pipeline. Ships claude, codex, gemini adapters.

- Domain terms + invariants: `docs/CONTEXT.md`
- Code rubric (cite rule IDs in review): `CODE_STANDARDS.md` — MOD / ERR / STY / CMT / GIT / ANTI
- Test rules: `.claude/standards/tests.md` — TST-1..22

## Branch model

`next` is trunk; `main` is not. Feature/fix branches → PR to `next` (squash-merged). Every merge to `next` or `main` that touches `src/**` auto-cuts a release: `next`→RC (`--preRelease=rc`), `main`→stable. `main` advances only on a deliberate `next→main` promotion PR.

- Never push to `main`/`next` directly (the git hook blocks it).
- Never merge any branch without an explicit human go — merges are human-triggered.
- Squash-merge hides merge state: verify with `gh pr list --state all --head <branch>`, not `git branch --merged`.

## Release

`release-it` driven by `.github/workflows/release.yml` + `.release-it.json`. Creates the GitHub Release (with cross-platform binaries) and the tag in one run. The prerelease flag derives from the version string (`x.y.z-rc.N` → prerelease), so a stable `x.y.z` publishes as Latest.

## Dev loop — one issue → one PR

Unit of work = one GitHub issue; its body carries goal, acceptance criteria, plan-file path, base branch.

**Implement** — strict TDD: failing test → minimal code → green, per acceptance item. Every criterion maps to ≥1 behavior test (assert user-facing output, not internal calls). `bun run check` (format + lint + typecheck + test) green before any commit. Atomic conventional commits. One issue per PR; no drive-by changes. Oversized issue (>~10 todos) → stop and suggest splitting.

**Review** — adversarial; find problems. CI is the source of truth — never run `bun run check` during review. Map each acceptance criterion to its test in the diff (missing test = critical). Caller pre-fetches the diff and passes it inline (token-efficient — no re-reading files). Report findings ≥80 confidence as one bundled PR comment: `[file:line] — rule/criterion · problem · suggestion · confidence`. LGTM only at zero findings.

**Fix** — only changes that resolve a review comment; reply to each (`fixed in <sha>` / pushback with reason / out-of-scope → follow-up issue). Address the latest review round only. `git add` only touched files, never `-A`. Genuinely blocked → label `needs-human` and escalate, never dismiss silently.

## Commands

- `bun run check` — the gate: format + lint + typecheck + test
- `bun run build` — compile to `bin/agup`
- `bun test tests/` — tests only
