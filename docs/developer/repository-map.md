# Repository Map

## Top-Level Directories

| Path                 | Purpose                                                     |
| -------------------- | ----------------------------------------------------------- |
| `apps/manager`       | Manager frontend, backend, nginx config, tests, shared TS.  |
| `apps/server`        | Odyssey Server services, workers, tools, tests, shared Py.  |
| `packages/contracts` | Canonical cross-app JSON Schema contracts and generated IO. |
| `infra/compose`      | Cross-app Docker Compose orchestration files.               |
| `infra/docker`       | Cross-app Dockerfiles and repo-level image assembly.        |
| `tests/integration`  | Full-stack smoke and browser tests.                         |
| `scripts`            | Root automation scripts.                                    |
| `docs`               | User, operator, developer, and tool docs.                   |
| `examples`           | Sample data for demos, docs, and manual testing.            |

## Package Roles

| Package                      | Role                      | Deployable |
| ---------------------------- | ------------------------- | ---------- |
| `@odyssey/manager`           | Manager app workspace.    | Yes        |
| `@odyssey/manager-backend`   | Manager backend service.  | Yes        |
| `@odyssey/manager-frontend`  | Manager frontend build.   | Yes        |
| `@odyssey/shared`            | Manager-local shared TS.  | No         |
| `@odyssey/server`            | Server app workspace.     | Yes        |
| `@odyssey/contracts`         | Shared contract package.  | No         |
| `@odyssey/integration-tests` | Integration test harness. | No         |

## Where Code Should Go

| Need                                            | Location                         |
| ----------------------------------------------- | -------------------------------- |
| Manager UI behavior                             | `apps/manager/services/frontend` |
| Manager API behavior                            | `apps/manager/services/backend`  |
| Manager-only shared TS schemas/types            | `apps/manager/shared`            |
| Server API, workers, shared Python runtime code | `apps/server`                    |
| Cross-app JSON contracts                        | `packages/contracts/schemas`     |
| Full-stack smoke/browser tests                  | `tests/integration`              |
| Reusable demo/sample data                       | `examples`                       |
| Standalone server-side dev/test tools           | `apps/server/tools`              |
| Root orchestration and Docker runtime           | `infra`                          |
| Service-specific Dockerfiles                    | Owning service directory         |
