# Linting and Formatting

The repository uses ESLint and Prettier for TypeScript/JavaScript/Astro/docs
formatting and linting, plus ruff for server Python linting.

## Commands

```sh
pnpm format
pnpm format:check
pnpm lint
pnpm lint:manager
pnpm lint:server
```

## Editor Behavior

The devcontainer and workspace settings enable:

- Format on save.
- Prettier as the default formatter.
- Astro formatter for `.astro` files.
- ESLint fix-on-save where supported.

## Current Lint Posture

Manager lint currently reports many existing issues as warnings. New code
should avoid adding warnings. Existing warning cleanup can be done
incrementally.

## Formatting Scope

The root formatter covers:

- Manager JS/TS/TSX/Astro/JSON/CSS/Markdown.
- Integration test JS/TS/JSON/Markdown.
- Top-level Markdown/JSON.
- Top-level `docs/**/*.md`.
