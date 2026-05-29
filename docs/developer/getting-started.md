# Getting Started

This guide starts from a fresh checkout and ends with a runnable local Odyssey
Health stack.

## Prerequisites

- Docker and Docker Compose.
- VS Code or another editor that can open the devcontainer.
- Node and pnpm only if running outside the devcontainer.

The recommended workflow is to open the repository root in the devcontainer.

## Setup

From the repository root:

```sh
pnpm install
pnpm server:install
```

The devcontainer post-create command runs the bootstrap script automatically,
but these commands are safe to run again when dependencies change.

## Validate the Codebase

Run the normal pre-commit gate:

```sh
pnpm check
```

This runs formatting checks, contract checks, linting, type checks, tests,
builds, and version validation.

## Start the Stack

```sh
pnpm compose:up
```

In another terminal:

```sh
pnpm compose:ps
curl http://localhost:8000/system/health
curl http://localhost:6500
```

## Run Live-Stack Tests

After the stack is running:

```sh
pnpm integration:test
pnpm integration:test:browser
```

Or run the full local gate:

```sh
pnpm check:full
```

## Common Local URLs

| Service        | URL                                   |
| -------------- | ------------------------------------- |
| Manager UI     | `http://localhost:6500`               |
| Odyssey Server | `http://localhost:8000/system/health` |
| InfluxDB       | `http://localhost:8087/ping`          |

## Related Docs

- [Commands](./commands.md)
- [Devcontainer](./devcontainer.md)
- [Testing](./testing.md)
