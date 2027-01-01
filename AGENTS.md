# agup

Bun + TypeScript CLI that brings each agent in line with one canonical source: instructions (compose → cache → symlink), settings, hooks and subagents.

- Trunk is `next`, not `main`; PRs target `next`. Never push `main`/`next` or merge without an explicit go.
- `bun run check` (format + lint + typecheck + test) passes before every commit.
- Vocabulary: `CONTEXT.md`. Code rubric: `CODE_STANDARDS.md`.
