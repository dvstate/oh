# Commands

Run commands from the repository root unless noted otherwise.

## Primary Gates

| Command                     | Purpose                                                       | Requires Stack |
| --------------------------- | ------------------------------------------------------------- | -------------- |
| `pnpm check`                | Normal pre-commit gate.                                       | No             |
| `pnpm check:full`           | `pnpm check` plus live-stack API and browser smoke tests.     | Yes            |
| `pnpm check:full:preflight` | Verify the full Compose stack and endpoints for `check:full`. | Yes            |

## Setup

| Command               | Purpose                                                           |
| --------------------- | ----------------------------------------------------------------- |
| `pnpm install`        | Install Node workspace dependencies.                              |
| `pnpm approve-builds` | Approve trusted dependency build scripts.                         |
| `pnpm rebuild bcrypt` | Rebuild the Manager backend native bcrypt binding after approval. |
| `pnpm server:install` | Create/update server Python environment.                          |

## Build, Test, Lint

| Command              | Purpose                                                    |
| -------------------- | ---------------------------------------------------------- |
| `pnpm build`         | Build manager, server, contracts, tests using Turbo cache. |
| `pnpm build:cold`    | Force a full rebuild without reusing Turbo task cache.     |
| `pnpm build:manager` | Build Manager.                                             |
| `pnpm build:server`  | Build Server.                                              |
| `pnpm test`          | Run package test targets.                                  |
| `pnpm test:apps`     | Run Manager and Server tests.                              |
| `pnpm lint`          | Run lint targets.                                          |
| `pnpm typecheck`     | Run TypeScript/package type checks.                        |
| `pnpm format`        | Apply Prettier formatting.                                 |
| `pnpm format:check`  | Check Prettier formatting.                                 |

## Contracts

| Command                | Purpose                                             |
| ---------------------- | --------------------------------------------------- |
| `pnpm contracts:build` | Generate contract artifacts.                        |
| `pnpm contracts:check` | Validate contracts, examples, and generated output. |

## Manager

| Command                     | Purpose                                                    |
| --------------------------- | ---------------------------------------------------------- |
| `pnpm manager:dev`          | Start Manager frontend/backend/watch tasks only.           |
| `pnpm manager:dev:all`      | Start standalone Manager dev services, including Redis.    |
| `pnpm manager:dev:all:stop` | Stop standalone Manager dev services started by `dev:all`. |
| `pnpm manager:build`        | Build Manager.                                             |
| `pnpm manager:lint`         | Lint Manager.                                              |
| `pnpm manager:test`         | Run Manager unit tests.                                    |

If `pnpm install` reports ignored build scripts for `bcrypt`, approve trusted
build scripts with `pnpm approve-builds`, then run `pnpm rebuild bcrypt`.
Without this, Manager backend startup can fail because `bcrypt_lib.node` was not
built or downloaded.

## Server

| Command                    | Purpose                                                  |
| -------------------------- | -------------------------------------------------------- |
| `pnpm server:dev`          | Start Server development services.                       |
| `pnpm server:dev:all`      | Start all Server dev containers with bind mounts/reload. |
| `pnpm server:dev:all:stop` | Stop Server dev containers started by `server:dev:all`.  |
| `pnpm server:install`      | Install Python dev/test deps.                            |
| `pnpm server:build`        | Compile-check server Python.                             |
| `pnpm server:lint`         | Run server ruff lint.                                    |
| `pnpm server:test`         | Run server pytest suite.                                 |

Server development runs the server-only Compose stack in `apps/server`. The dev
stack bind-mounts source code into the containers and runs the FastAPI API with
reload, so normal API code changes do not require rebuilding the image.

Pass `--build` to `pnpm server:dev:all` when Docker needs a no-cache rebuild:

```sh
pnpm server:dev:all --build
```

## Compose

| Command                    | Purpose                     |
| -------------------------- | --------------------------- |
| `pnpm compose:config`      | Render dev Compose config.  |
| `pnpm compose:config:test` | Render test Compose config. |
| `pnpm compose:up`          | Build/start dev stack.      |
| `pnpm compose:ps`          | Show stack status.          |
| `pnpm compose:logs`        | Follow stack logs.          |
| `pnpm compose:down`        | Stop dev stack.             |

Cross-app Compose files live in `infra/compose`. App-only Compose files live
with the owning app, such as the Server dev/prod Compose files under
`apps/server`. Service Dockerfiles live beside the service source they build
unless the Dockerfile assembles artifacts across apps, in which case it belongs
in `infra/docker`.

`pnpm check` already includes `pnpm build`, so a separate build is not required
before committing if `pnpm check` passes. `pnpm compose:up` also passes
`--build` to Docker Compose, so it rebuilds container images before starting the
development stack.

## Versioning

| Command                 | Purpose                           |
| ----------------------- | --------------------------------- |
| `pnpm version:info`     | Print package and image versions. |
| `pnpm version:check`    | Validate version/image mapping.   |
| `pnpm changeset`        | Create a Changeset.               |
| `pnpm version-packages` | Apply pending Changesets.         |
