# Server Architecture

Odyssey Server is the runtime data receiver and server-side processing system
for publisher data, health checks, streaming, and service health.

## Component Diagram

```mermaid
flowchart TB
    Publisher[Data Publishers] -->|HTTP sensor data| API[Odyssey Server<br/>FastAPI port 8000]
    Manager[Manager] <-->|REST/WebSocket| API

    subgraph "Server Services"
        API
        Worker[Health Check Worker]
        InfluxPublisher[Influx Publisher]
        Monitor[System Health Monitor]
    end

    API --> Redis[(server-redis)]
    Redis --> Worker
    Worker --> Redis
    API -. WebSocket stream .-> InfluxPublisher
    InfluxPublisher --> Influx[(InfluxDB port 8087)]
    Monitor --> API
    Monitor --> Redis
    Monitor --> Influx

    Shared[apps/server/shared] -. Models/auth/utils .-> API
    Shared -. Models/auth/utils .-> Worker
    Shared -. Models/auth/utils .-> InfluxPublisher
    Shared -. Models/auth/utils .-> Monitor
    Contracts[packages/contracts] -. Alignment .-> Shared
```

## Responsibilities

- Ingest publisher sensor data.
- Authenticate publishers and managers.
- Expose server health and administrative APIs.
- Stream sensor data to connected clients.
- Queue/cache runtime data in Redis.
- Evaluate mission health checks through workers.
- Publish time-series data to InfluxDB.
- Report component health through the system health monitor.

## Important Directories

| Path                                         | Purpose                              |
| -------------------------------------------- | ------------------------------------ |
| `apps/server/services/odyssey-server`        | FastAPI server application.          |
| `apps/server/services/health-check-worker`   | Health-check processing worker.      |
| `apps/server/services/influx-publisher`      | Stream-to-Influx publishing service. |
| `apps/server/services/system-health-monitor` | Component health monitor.            |
| `apps/server/shared`                         | Shared Python models/auth/utilities. |
| `apps/server/tools`                          | Server-side development/test tools.  |
| `apps/server/tests`                          | Server pytest suite.                 |

## Related Docs

- [Odyssey Server Overview](../user/server-overview.md)
- [Server API](../developer/server-api.md)
- [Health and Monitoring](../operator/health-and-monitoring.md)
