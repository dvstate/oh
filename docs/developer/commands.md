# Commands

Run commands from the repository root unless noted otherwise.

## Primary Gates

| Command           | Purpose                                                   | Requires Stack |
| ----------------- | --------------------------------------------------------- | -------------- |
| `pnpm check`      | Normal pre-commit gate.                                   | No             |
| `pnpm check:full` | `pnpm check` plus live-stack API and browser smoke tests. | Yes            |

## Setup

| Command               | Purpose                                  |
| --------------------- | ---------------------------------------- |
| `pnpm install`        | Install Node workspace dependencies.     |
| `pnpm server:install` | Create/update server Python environment. |

## Build, Test, Lint

| Command             | Purpose                                  |
| ------------------- | ---------------------------------------- |
| `pnpm build`        | Build manager, server, contracts, tests. |
| `pnpm build:apps`   | Build Manager and Server.                |
| `pnpm test`         | Run package test targets.                |
| `pnpm test:apps`    | Run Manager and Server tests.            |
| `pnpm lint`         | Run lint targets.                        |
| `pnpm typecheck`    | Run TypeScript/package type checks.      |
| `pnpm format`       | Apply Prettier formatting.               |
| `pnpm format:check` | Check Prettier formatting.               |

## Contracts

| Command                | Purpose                                             |
| ---------------------- | --------------------------------------------------- |
| `pnpm contracts:build` | Generate contract artifacts.                        |
| `pnpm contracts:check` | Validate contracts, examples, and generated output. |

## Manager

| Command              | Purpose                          |
| -------------------- | -------------------------------- |
| `pnpm manager:build` | Build Manager.                   |
| `pnpm manager:lint`  | Lint Manager.                    |
| `pnpm manager:test`  | Run Manager unit tests.          |
| `pnpm dev:manager`   | Start Manager development tasks. |

## Server

| Command               | Purpose                         |
| --------------------- | ------------------------------- |
| `pnpm server:install` | Install Python dev/test deps.   |
| `pnpm server:build`   | Compile-check server Python.    |
| `pnpm server:lint`    | Run server ruff lint.           |
| `pnpm server:test`    | Run server pytest suite.        |
| `pnpm dev:server`     | Start server development tasks. |

## Compose

| Command                    | Purpose                     |
| -------------------------- | --------------------------- |
| `pnpm compose:config`      | Render dev Compose config.  |
| `pnpm compose:config:test` | Render test Compose config. |
| `pnpm compose:up`          | Build/start dev stack.      |
| `pnpm compose:ps`          | Show stack status.          |
| `pnpm compose:logs`        | Follow stack logs.          |
| `pnpm compose:down`        | Stop dev stack.             |

## Versioning

| Command                 | Purpose                           |
| ----------------------- | --------------------------------- |
| `pnpm version:info`     | Print package and image versions. |
| `pnpm version:check`    | Validate version/image mapping.   |
| `pnpm changeset`        | Create a Changeset.               |
| `pnpm version-packages` | Apply pending Changesets.         |
