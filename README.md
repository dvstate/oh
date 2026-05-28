# Odyssey Health

Monorepo for Odyssey Health manager, server, shared contracts, infrastructure,
and integration tests.

## Status

The monorepo shell exists and application code has been copied into
`apps/manager` and `apps/server`. The manager builds and unit tests run from the
new location. Server syntax compilation runs from the new location; server lint
and pytest require the root devcontainer or another Python 3.10+ environment.
See [MONOREPO_MIGRATION_PLAN.md](./MONOREPO_MIGRATION_PLAN.md) for detailed
phase status and progress notes.

## Layout

```text
apps/
  manager/        # Odyssey Health Manager app
  server/         # Odyssey Health Server app
packages/
  contracts/      # Shared language-neutral contracts
infra/
  compose/        # Docker Compose orchestration
  docker/         # Shared Docker support assets
tests/
  integration/    # Full-system integration tests
scripts/          # Repo-level automation
docs/             # Monorepo and system documentation
```

## Tooling

- pnpm workspaces for package layout.
- Turborepo for task orchestration and caching.
- Changesets for package/app versioning and changelogs.
- GitLab CI for CI/CD execution.
- Docker and Docker Compose for runtime packaging and integration environments.

## Planned Commands

Common root commands:

```sh
pnpm install
pnpm lint
pnpm test
pnpm build
pnpm typecheck
pnpm contracts:build
pnpm integration:test
pnpm changeset
```

Migration-stage app commands:

```sh
pnpm build:apps
pnpm typecheck:apps
pnpm manager:build
pnpm manager:test
pnpm server:build
pnpm server:install
pnpm server:lint
pnpm server:test
pnpm compose:config
pnpm compose:up
pnpm compose:down
```

## Devcontainer

Open the monorepo root in VS Code and use the root `.devcontainer/`
configuration. Its post-create bootstrap installs pnpm dependencies, creates
`apps/server/.venv`, installs server Python development dependencies, and builds
the manager shared package.

The server dependency installer requires Python 3.10 or newer because the test
tooling uses `pytest>=9`. The root devcontainer uses Python 3.11.

## Compose

Root compose commands use the files under `infra/compose/`.

- `pnpm compose:config` renders the development stack configuration.
- `pnpm compose:up` starts the development stack with builds.
- `pnpm compose:down` stops the development stack.
- `pnpm compose:config:test` renders the test stack configuration.

The initial compose migration keeps the original app compose files in place
while the root stack is verified. The root stack image build has been verified;
container startup and runtime health checks still need a separate pass.

## Migration Principle

Deployable units live under `apps/`. Shared contracts and libraries live under
`packages/`. Runtime orchestration lives under `infra/`.
