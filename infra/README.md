# Infrastructure

`infra/compose` is the canonical home for cross-app Docker Compose files.

Compose files that describe the full Odyssey Health stack live at the
repository level.

Service-owned Dockerfiles stay near the service source they build:

- `apps/server/services/*/Dockerfile`
- `apps/manager/services/redis/Dockerfile`
- `apps/server/tools/publisher-simulator/Dockerfile`

`infra/docker` is reserved for repo-level image assembly that crosses app
boundaries, such as the Manager backend and nginx images.

App-only Compose files can live with the owning app. For example, the
server-only dev and production helper scripts use `apps/server/docker-compose.yml`,
`apps/server/docker-compose.dev.yml`, and `apps/server/docker-compose.prod.yml`.
