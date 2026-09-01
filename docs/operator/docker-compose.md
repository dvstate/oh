# Docker Compose

The Compose files under `infra/compose/` are the canonical cross-app local
orchestration files for Odyssey Health. App-only stacks live with the owning
app.

## Compose Files

| File                                    | Purpose                      |
| --------------------------------------- | ---------------------------- |
| `infra/compose/docker-compose.yml`      | Base service definitions.    |
| `infra/compose/docker-compose.dev.yml`  | Development overrides.       |
| `infra/compose/docker-compose.test.yml` | Test-oriented configuration. |

Server-only Compose files live with the Server app:

| File                                  | Purpose                            |
| ------------------------------------- | ---------------------------------- |
| `apps/server/docker-compose.yml`      | Server-only base definitions.      |
| `apps/server/docker-compose.dev.yml`  | Server-only development overrides. |
| `apps/server/docker-compose.prod.yml` | Server-only production overrides.  |

Full-stack development containers use the `oh-dev-*` name prefix. Server-only
development containers use the `oh-dev-server-*` name prefix. Test containers
use `oh-test-*`.

## File Ownership

Use this rule when adding or moving Docker files:

| File Type                        | Location        | Reason                                         |
| -------------------------------- | --------------- | ---------------------------------------------- |
| Cross-app Compose files          | `infra/compose` | Compose wires multiple apps/services together. |
| App-only Compose files           | Owning app      | The stack belongs to one app boundary.         |
| Service-specific Dockerfiles     | Owning service  | The image changes with that service source.    |
| Cross-app/build-glue Dockerfiles | `infra/docker`  | The image assembles repo-level artifacts.      |

Examples:

- Server Python service Dockerfiles live under `apps/server/services/*`.
- Manager Redis lives under `apps/manager/services/redis`.
- Manager backend/nginx production-style images live under `infra/docker`
  because they assemble build output across the monorepo.

## Root Commands

Run from the repository root:

```sh
pnpm compose:config
pnpm compose:config:test
pnpm compose:up
pnpm compose:ps
pnpm compose:logs
pnpm compose:down
```

`pnpm compose:up` builds and starts the development stack using the base and
development Compose files.

If port `6500` is already in use, publish the Manager UI on another host port:

```sh
MANAGER_HOST_PORT=6502 pnpm compose:up
```

`pnpm server:dev:all` starts the server-only dev stack from `apps/server`.

## Host Path Mapping

The devcontainer sets `OH_REPO_ROOT` so Docker Compose can resolve host-visible
paths while commands run inside the container. If an older devcontainer session
does not have this variable, rebuild/reopen the devcontainer.

## Startup Verification

After startup, verify:

```sh
pnpm compose:ps
curl http://localhost:8000/system/health
curl http://localhost:6500
curl http://localhost:8087/ping
```

When `MANAGER_HOST_PORT` is set, use that port for the Manager UI curl instead.

## Resetting the Stack

Use `pnpm compose:down` to stop the development stack. If local volumes or
state need to be reset, inspect the Compose files first and remove only the
volumes you intend to discard.

## Related Docs

- [Services and Ports](./services-and-ports.md)
- [Configuration](./configuration.md)
- [Health and Monitoring](./health-and-monitoring.md)
