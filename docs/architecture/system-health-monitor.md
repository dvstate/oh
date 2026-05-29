# System Health Monitor

The System Health Monitor is a server-side service that checks component health
and publishes overall status into Redis for server APIs and operators.

## Monitor Flow

```mermaid
flowchart LR
    SHM[System Health Monitor]

    SHM -->|PING| Redis[(server-redis)]
    SHM -->|GET /system/health| Server[Odyssey Server]
    SHM -->|GET /ping| Influx[(InfluxDB)]
    SHM -->|SET system:health:status| Redis

    API[Server API] -->|GET /system/status| Server
    Server -->|Read system:health:status| Redis
```

## Checks

| Service        | Check Method | Endpoint         | Success Criteria   |
| -------------- | ------------ | ---------------- | ------------------ |
| Redis          | PING command | N/A              | Ping succeeds.     |
| Odyssey Server | HTTP GET     | `/system/health` | Status 200 or 204. |
| InfluxDB       | HTTP GET     | `/ping`          | Status 200 or 204. |

## Health Determination

The monitor currently uses an all-or-nothing approach:

- If all checks pass, the system status is healthy.
- If any check fails, the system status is unhealthy with failure messages.

The status is stored in Redis with a short TTL. If the monitor stops, the key
expires and the system can report that monitor status is unavailable.

## Related Docs

- [Health and Monitoring](../operator/health-and-monitoring.md)
- [Server Architecture](./server-architecture.md)
