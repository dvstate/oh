# Configuration

Configuration is split between tracked development/test defaults, environment
variables, Docker Compose settings, and service-specific files.

## Tracked Development Defaults

The Manager backend includes tracked development and test environment files:

| File                                             | Purpose                     |
| ------------------------------------------------ | --------------------------- |
| `apps/manager/services/backend/.env.development` | Local development defaults. |
| `apps/manager/services/backend/.env.testing`     | Automated test defaults.    |

These files are intentionally allowed by `.gitignore`. They contain local/test
defaults, including default credentials, and must not be treated as production
secret management.

## Secret Handling

For shared, staging, or production environments:

- Do not use local default passwords.
- Provide environment-specific credentials through approved secret management.
- Do not commit private keys, production tokens, or real passwords.
- Keep `.env.example` files for documentation, not secret storage.

## Important Manager Settings

| Setting                  | Meaning                              |
| ------------------------ | ------------------------------------ |
| `PORT`                   | Manager backend HTTP port.           |
| `HEALTH_MANAGER_ID`      | Manager identity used by the system. |
| `CORS_ORIGINS`           | Allowed frontend origins.            |
| `REDIS_HOST`/`REDIS_URL` | Redis connection settings.           |
| `JWT_EXPIRATION_HOURS`   | Authentication token lifetime.       |
| `ADMIN_USERNAME`         | Default local/test admin username.   |
| `ADMIN_PASSWORD`         | Default local/test admin password.   |
| `KEYS_DIR`               | Local key storage directory.         |
| `LOG_LEVEL`              | Manager backend log verbosity.       |

## Server Configuration

Server configuration is distributed across:

- `apps/server/services/odyssey-server/config/`
- root Compose environment.
- service-specific requirements and runtime settings.
- shared Python models under `apps/server/shared/`.

Operators should prefer Compose and environment configuration over editing
source files.

## Related Docs

- [Docker Compose](./docker-compose.md)
- [Services and Ports](./services-and-ports.md)
- [Developer Generated Files](../developer/generated-files.md)
