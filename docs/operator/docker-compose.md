# Docker Compose

The root Compose files under `infra/compose/` run the local Odyssey Health
stack.

## Compose Files

| File                                    | Purpose                      |
| --------------------------------------- | ---------------------------- |
| `infra/compose/docker-compose.yml`      | Base service definitions.    |
| `infra/compose/docker-compose.dev.yml`  | Development overrides.       |
| `infra/compose/docker-compose.test.yml` | Test-oriented configuration. |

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

## Resetting the Stack

Use `pnpm compose:down` to stop the development stack. If local volumes or
state need to be reset, inspect the Compose files first and remove only the
volumes you intend to discard.

## Related Docs

- [Services and Ports](./services-and-ports.md)
- [Configuration](./configuration.md)
- [Health and Monitoring](./health-and-monitoring.md)
