# Manager Architecture

Odyssey Health Manager is the user-facing application for mission
configuration, active mission monitoring, user administration, and operational
tools.

## Component Diagram

```mermaid
flowchart TB
    User[User Browser] --> Nginx[manager<br/>nginx, port 6500]
    Nginx --> Frontend[Astro/React Frontend]
    Nginx --> Backend[Express Backend<br/>port 6501]

    subgraph "Manager Backend Domains"
        Auth[Auth]
        Missions[Missions]
        ActiveMission[Active Mission]
        HealthChecks[Health Checks]
        Settings[Settings]
        Admin[Admin]
        Tools[Tools APIs]
    end

    Backend --> Auth
    Backend --> Missions
    Backend --> ActiveMission
    Backend --> HealthChecks
    Backend --> Settings
    Backend --> Admin
    Backend --> Tools

    Backend --> Redis[(manager-redis)]
    Backend --> Server[Odyssey Server APIs]
    Shared[apps/manager/shared] -. Types and schemas .-> Frontend
    Shared -. Types and schemas .-> Backend
    Contracts[packages/contracts] -. Alignment .-> Shared
```

## Responsibilities

- Serve Manager UI through nginx.
- Authenticate users and protect Manager APIs.
- Store Manager users, missions, settings, and active mission state.
- Provide mission and health-check editing workflows.
- Communicate with Odyssey Server instances where configured.
- Expose admin and debugging tools.

## Important Directories

| Path                             | Purpose                          |
| -------------------------------- | -------------------------------- |
| `apps/manager/services/frontend` | Astro/React UI.                  |
| `apps/manager/services/backend`  | Express backend API.             |
| `apps/manager/services/nginx`    | nginx config.                    |
| `apps/manager/shared`            | Manager-local shared TS schemas. |
| `apps/manager/tests`             | Manager unit/integration tests.  |

## Related Docs

- [Manager Overview](../user/manager-overview.md)
- [Repository Map](../developer/repository-map.md)
- [Contracts and Schemas](../developer/contracts-and-schemas.md)
