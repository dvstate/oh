# Services and Ports

This page describes the local development service map.

## Primary Endpoints

| Service        | URL                                   | Purpose                                                                                |
| -------------- | ------------------------------------- | -------------------------------------------------------------------------------------- |
| Manager UI     | `http://localhost:6500`               | Browser app and nginx entry. Set `MANAGER_HOST_PORT` to publish a different host port. |
| Manager API    | Proxied through Manager nginx         | Manager backend API.                                                                   |
| Odyssey Server | `http://localhost:8000/system/health` | Server health/API endpoint.                                                            |
| InfluxDB       | `http://localhost:8087/ping`          | Time-series database ping.                                                             |

## Common Containers

In development, Compose prefixes these names with the project name. Full-stack
dev uses `oh-dev`; server-only dev uses `oh-dev-server`.

| Container/Service              | Purpose                                   |
| ------------------------------ | ----------------------------------------- |
| `manager`                      | Manager nginx frontend/API proxy.         |
| `manager-api`                  | Manager API, auth, missions, settings.    |
| `manager-redis`                | Manager Redis state/cache.                |
| `server`                       | Server API and publisher data receiver.   |
| `server-redis`                 | Server Redis state/queue support.         |
| `server-influxdb`              | Server InfluxDB time-series data storage. |
| `server-health-check-worker`   | Server-side background health processing. |
| `server-influx-publisher`      | Server-side Influx publishing service.    |
| `server-system-health-monitor` | Server/system health monitoring service.  |
| `oh-tools-publisher-simulator` | Optional standalone simulator container.  |

## Related Docs

- [Docker Compose](./docker-compose.md)
- [Health and Monitoring](./health-and-monitoring.md)
- [Publisher Simulator](../tools/publisher-simulator.md)
