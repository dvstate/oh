# Operator Overview

Operator documentation covers running, configuring, monitoring, and
troubleshooting Odyssey Health environments.

## Operator Responsibilities

- Start and stop the local or deployed stack.
- Configure service environment variables and secrets.
- Monitor service health.
- Understand ports, containers, and service dependencies.
- Support Manager and Odyssey Server connectivity.
- Keep development/test defaults separate from shared or production settings.

## Primary Runtime Components

| Component       | Role                                                 |
| --------------- | ---------------------------------------------------- |
| Manager nginx   | Serves Manager UI and proxies Manager API requests.  |
| Manager backend | Handles Manager API, auth, missions, and settings.   |
| Odyssey Server  | Receives publisher data and exposes server APIs.     |
| Redis           | Runtime state/cache for Manager and server services. |
| InfluxDB        | Time-series storage used by server-side data flows.  |
| Workers         | Server-side background processing services.          |

## Common Tasks

- [Run Docker Compose](./docker-compose.md)
- [Configure Services](./configuration.md)
- [Review Services and Ports](./services-and-ports.md)
- [Monitor Health](./health-and-monitoring.md)
- [Troubleshoot Runtime Issues](./troubleshooting.md)
