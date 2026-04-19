# Phase 1 — CLI scaffold

## Persona

Wear the `agup-implementer` hat (`.claude/agents/agup-implementer.md`) for writing code + tests. Self-review with `agup-reviewer` (`.claude/agents/agup-reviewer.md`). Address comments with `agup-fixer` (`.claude/agents/agup-fixer.md`). End of phase = one PR, `bun run check` green.

## Goal

Bun + TypeScript CLI project at `~/workspace/lab/agup/` with the same toolchain as plog. `bun run check` green on empty sources; `bun run build` produces a runnable binary.

## Steps

1. Mirror the plog toolchain files (copy + adapt) from `/Users/k1/Logbook/`:
   - `.mise.toml` — Bun, lefthook, oxlint, oxfmt pinned to same versions.
   - `package.json` — `name: "agup"`, `private: true`, scripts: `format`, `format:check`, `lint`, `typecheck`, `test`, `build` (= `bun build src/cli.ts --compile --outfile bin/agup`), `check`, `check:fix`, `postinstall: lefthook install`.
   - `tsconfig.json` — strict + `noUncheckedIndexedAccess` + `noImplicitOverride` + `exactOptionalPropertyTypes` + `moduleResolution: bundler` + `types: ["bun"]`.
   - `lefthook.yml` — pre-commit: format:check → lint → typecheck → test.
   - `bunfig.toml` — `[test] root = "tests"`.
   - `.oxlintrc.json` — `ignorePatterns: ["node_modules", "bin", "dist", "tmp"]`; rule `typescript/consistent-type-assertions: never`.
   - `.prettierignore` — `*.md bun.lock dist/ node_modules/ bin/ tmp/`.
2. `src/cli.ts` — argv dispatcher. Subcommands: `sync`, `overlay`, `clean`, `--version`, `--help`. Unknown subcommand → help + exit 1.
3. `src/commands/{sync,overlay,clean}.ts` — empty exports; phases 2–4 fill them in.
4. `tests/smoke.test.ts` — spawn `agup --version`, expect exit 0 and version string.
5. `mise install && bun install && bun run check && bun run build`.
6. Symlink binary: `ln -s $(pwd)/bin/agup ~/.local/bin/agup` (create `~/.local/bin/` first if missing).

## Acceptance

- `cd ~/workspace/lab/agup && bun run check` exits 0.
- `bun run build` produces `bin/agup`.
- `~/.local/bin/agup --version` prints a version.
- Unknown subcommand prints help and exits non-zero.
- `.git/hooks/pre-commit` exists.

## Notes

- Don't implement `sync`/`overlay`/`clean` logic here — just the scaffolding + routing. Phases 2–4 add behavior.
- Reuse plog's tooling versions exactly; don't drift.
