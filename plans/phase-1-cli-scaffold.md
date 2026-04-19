# Phase 2 — CLI scaffold

## Goal

Create a Bun + TypeScript CLI project at `~/workspace/lab/agup/` with the same toolchain as the plog CLI. Passes `bun run check` green on an empty source, produces a runnable binary.

## Steps

1. Mirror the plog scaffold from `/Users/k1/Logbook/`:
   - `.mise.toml` pinning Bun, lefthook, oxlint, oxfmt (same versions as plog).
   - `package.json` with scripts: `format`, `format:check`, `lint`, `typecheck`, `test`, `build`, `check`, `check:fix`; devDeps `@types/bun`, `typescript`.
   - `tsconfig.json` — `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `exactOptionalPropertyTypes`, `noFallthroughCasesInSwitch`, `moduleResolution: bundler`, `types: ["bun"]`.
   - `lefthook.yml` pre-commit: format:check → lint → typecheck → test.
   - `bunfig.toml` — `[test] root = "tests"`.
   - `.oxlintrc.json` with `ignorePatterns` + `typescript/consistent-type-assertions: never`.
   - `.prettierignore` with `*.md bun.lock dist/ node_modules/ bin/ tmp/`.
2. `src/cli.ts` — minimal stub that parses `argv[2]` as subcommand, prints help for unknown, exits 0 for `--version`.
3. `src/commands/{new,overlay,sync,clean}.ts` — empty exports (phases 3–5 fill them in).
4. `tests/smoke.test.ts` — one test asserting `spawn(["bun", "run", "src/cli.ts", "--version"])` exits 0 and prints a version.
5. `mise install` + `bun install` + `lefthook install` + `bun run check` + `bun run build` — all green.
6. Symlink `~/.local/bin/agup` → built binary `~/workspace/lab/agup/bin/agup`.

## Acceptance

- `cd ~/workspace/lab/agup && bun run check` exits 0.
- `bun run build` produces `bin/agup`.
- `~/.local/bin/agup --version` prints a version.
- Unknown subcommand prints help and exits non-zero.
- Lefthook pre-commit installed (`.git/hooks/pre-commit` exists).

## Notes

- Don't implement `new`/`overlay`/`sync`/`clean` logic here — just the scaffolding + routing. Phases 3–5 add behavior.
- Reuse the plog tooling versions exactly; don't drift.
