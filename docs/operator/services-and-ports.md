# Services and Ports

This page describes the local development service map.

## Primary Endpoints

| Service        | URL                                   | Purpose                      |
| -------------- | ------------------------------------- | ---------------------------- |
| Manager UI     | `http://localhost:6500`               | Browser app and nginx entry. |
| Manager API    | Proxied through Manager nginx         | Manager backend API.         |
| Odyssey Server | `http://localhost:8000/system/health` | Server health/API endpoint.  |
| InfluxDB       | `http://localhost:8087/ping`          | Time-series database ping.   |

## Common Containers

| Container/Service       | Purpose                                      |
| ----------------------- | -------------------------------------------- |
| `manager-nginx`         | Serves frontend and proxies Manager backend. |
| `manager-backend`       | Manager API, auth, missions, settings.       |
| `odyssey-server`        | Server API and publisher data receiver.      |
| `manager-redis`         | Manager state/cache.                         |
| `server-redis`          | Server state/queue support.                  |
| `influxdb`              | Time-series data storage.                    |
| `health-check-worker`   | Server-side background health processing.    |
| `influx-publisher`      | Server-side Influx publishing service.       |
| `system-health-monitor` | Server/system health monitoring service.     |
| `publisher-simulator`   | Optional standalone simulator container.     |

## Debugging Ports

The devcontainer also forwards Python debugger port `5678` for server-side
debugging workflows.

## Related Docs

- [Docker Compose](./docker-compose.md)
- [Health and Monitoring](./health-and-monitoring.md)
- [Publisher Simulator](../tools/publisher-simulator.md)
