# Runtime Topology

The local development runtime is started with root Docker Compose commands and
uses the Compose files under `infra/compose`.

## Development Stack

```mermaid
flowchart TB
    Browser[Browser] --> Nginx[manager<br/>nginx, localhost:6500]
    Nginx --> Frontend[Manager Frontend<br/>static Astro build]
    Nginx --> ManagerAPI[manager-api<br/>Express API]
    ManagerAPI --> ManagerRedis[(manager-redis)]

    Browser --> ServerAPI[server<br/>localhost:8000]
    Publisher[Publisher Simulator<br/>optional localhost:8080] --> ServerAPI
    ServerAPI --> ServerRedis[(server-redis)]
    ServerAPI --> Influx[(InfluxDB<br/>localhost:8087)]
    ServerRedis --> Worker[server-health-check-worker]
    ServerAPI -. WebSocket .-> InfluxPublisher[server-influx-publisher]
    InfluxPublisher --> Influx
    SystemMonitor[server-system-health-monitor] --> ServerAPI
    SystemMonitor --> ServerRedis
    SystemMonitor --> Influx
```

## Primary Endpoints

| Service        | URL                                   |
| -------------- | ------------------------------------- |
| Manager UI     | `http://localhost:6500`               |
| Odyssey Server | `http://localhost:8000/system/health` |
| InfluxDB       | `http://localhost:8087/ping`          |
| Simulator      | `http://localhost:8080`               |

## Related Docs

- [Docker Compose](../operator/docker-compose.md)
- [Services and Ports](../operator/services-and-ports.md)
