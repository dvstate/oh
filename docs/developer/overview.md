# Developer Overview

Developer documentation covers working on the Odyssey Health monorepo: setup,
commands, tests, contracts, generated files, and contribution rules.

## Start Here

1. [Getting Started](./getting-started.md)
2. [Repository Map](./repository-map.md)
3. [Commands](./commands.md)
4. [Testing](./testing.md)
5. [Contracts and Schemas](./contracts-and-schemas.md)
6. [Server API](./server-api.md)

## Development Principles

- Use root commands when possible.
- Work inside the devcontainer for consistent Node, Python, Docker, and
  Playwright behavior.
- Keep cross-app schemas in `packages/contracts`.
- Keep app-local schemas inside the app when no other package consumes them.
- Do not edit generated files by hand.
- Run `pnpm check` before committing.
