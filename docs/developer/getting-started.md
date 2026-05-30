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

You do not need to run `pnpm build` separately before starting the stack when
following this guide. The build is already part of `pnpm check`, and
`pnpm compose:up` builds the Docker images it starts. Run `pnpm build` directly
when you want a focused local workspace build without the other checks, or
`pnpm build:cold` when you need to bypass Turbo's build cache.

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

## Run App-Local Development

For active Manager development with local frontend/backend processes and the
Manager Redis helper:

```sh
pnpm manager:dev:all
pnpm manager:dev:all:stop
```

For active Server development with containerized services, bind-mounted source
code, and FastAPI reload:

```sh
pnpm server:dev:all
pnpm server:dev:all:stop
```

Server app-local development still runs in Docker because the Server depends on
Redis, InfluxDB, workers, and service networking. The development Compose stack
bind-mounts Server source code into the containers and runs the API with reload,
so code changes are picked up without rebuilding the image for normal API edits.

## Run Live-Stack Tests

After the stack is running:

```sh
pnpm test:integration
pnpm test:integration:browser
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
