# System Health Monitor

The System Health Monitor is a dedicated service that continuously monitors the health of all system components and publishes the overall health status to Redis.

## Overview

```mermaid
flowchart LR
    SHM[System Health Monitor]

    SHM -->|PING| Redis[(Redis)]
    SHM -->|GET /system/health| OS[Odyssey Server]
    SHM -->|GET /ping| Influx[(InfluxDB)]

    SHM -->|SET system:health:status| Redis

    API[API Request] -->|GET /system/status| OS
    OS -->|GET system:health:status| Redis
```

## Health Checks Performed

The monitor checks three services on each interval:

| Service        | Check Method | Endpoint         | Success Criteria  |
| -------------- | ------------ | ---------------- | ----------------- |
| Redis          | PING command | N/A              | Returns `True`    |
| Odyssey Server | HTTP GET     | `/system/health` | Status 200 or 204 |
| InfluxDB       | HTTP GET     | `/ping`          | Status 200 or 204 |

## Health Determination Algorithm

The health determination uses a simple **all-or-nothing** approach:

```python
all_healthy = True

# Check each service
if not redis_healthy:
    all_healthy = False
    messages.append("Redis connection failed")

if not odyssey_healthy:
    all_healthy = False
    messages.append(odyssey_message)

if not influx_healthy:
    all_healthy = False
    messages.append(influx_message)

# Final determination
status = "healthy" if all_healthy else "unhealthy"
```

**Result**:

- If **ALL** services pass → `"healthy"`
- If **ANY** service fails → `"unhealthy"`

## Health Status Storage

The health status is stored in Redis with a time-to-live (TTL):

| Property  | Value                  |
| --------- | ---------------------- |
| Redis Key | `system:health:status` |
| TTL       | 60 seconds             |
| Format    | JSON                   |

### Status Object Schema

```json
{
  "status": "healthy" | "unhealthy",
  "messages": ["All services healthy"] | ["Redis connection failed", ...],
  "lastChecked": "2026-04-22T14:00:00.000000Z"
}
```

## Dead-Man's Switch

The 60-second TTL acts as a dead-man's switch:

1. If the monitor is running normally, it refreshes the status every 30 seconds
2. If the monitor stops or crashes, the Redis key expires after 60 seconds
3. When the API queries an expired/missing key, it returns `"unhealthy"` with message: "Health status not available - monitor may not be running"

This ensures that a failed monitor is detected automatically.

## API Integration

### `/system/status` Endpoint

The Odyssey Server's `/system/status` endpoint retrieves health status from Redis:

```python
async def get_health_status(redis_client) -> HealthStatus:
    try:
        health_json = await redis_client.get("system:health:status")

        if health_json:
            # Parse and return cached status
            return HealthStatus(**json.loads(health_json))
        else:
            # No status available - monitor not running
            return HealthStatus(
                status="unhealthy",
                messages=["Health status not available - monitor may not be running"],
                lastChecked=utc_now_iso()
            )
    except Exception as e:
        # Redis error
        return HealthStatus(
            status="unhealthy",
            messages=[f"Error reading health status: {str(e)}"],
            lastChecked=utc_now_iso()
        )
```

### `/system/health` Endpoint

This is a simple endpoint for container orchestration (Kubernetes, Docker health checks):

```python
@router.get("/system/health")
async def health_check():
    return {"status": "healthy", "timestamp": utc_now_iso()}
```

**Note**: This endpoint always returns `healthy` if the server is running. It does NOT reflect the overall system health - use `/system/status` for that.

## Configuration

The monitor is configured via environment variables:

| Variable                | Default                      | Description                   |
| ----------------------- | ---------------------------- | ----------------------------- |
| `REDIS_URL`             | `redis://redis:6379`         | Redis connection URL          |
| `ODYSSEY_SERVER_URL`    | `http://odyssey-server:8000` | Odyssey Server base URL       |
| `INFLUXDB_URL`          | `http://influxdb:8087`       | InfluxDB base URL             |
| `HEALTH_CHECK_INTERVAL` | `30.0`                       | Seconds between health checks |

### Internal Constants

| Constant            | Value      | Description          |
| ------------------- | ---------- | -------------------- |
| `health_status_ttl` | 60 seconds | Redis key TTL        |
| `http_timeout`      | 5 seconds  | HTTP request timeout |

## Failure Scenarios

### Redis Unavailable

- Monitor cannot store health status
- API falls back to "unhealthy" when it can't read from Redis

### Odyssey Server Unavailable

- HTTP request fails or times out
- Status set to "unhealthy" with message: "Odyssey Server connection failed"

### InfluxDB Unavailable

- HTTP request fails or times out
- Status set to "unhealthy" with message: "InfluxDB connection failed"

### Monitor Stopped

- Redis key expires after 60 seconds
- API returns "unhealthy" with message: "Health status not available - monitor may not be running"

## Logging

The monitor logs health check results at different levels:

| Level | Message                                             |
| ----- | --------------------------------------------------- |
| INFO  | "Health check complete: status=healthy, messages=1" |
| DEBUG | "✓ Redis is healthy"                                |
| ERROR | "Redis health check failed: {error}"                |

## Architecture Considerations

### Why a Separate Service?

The health monitor runs as a separate container to:

1. **Avoid self-reporting bias**: Services shouldn't report their own health
2. **Independent failure**: If the main server crashes, the monitor can detect it
3. **Centralized monitoring**: Single source of truth for system health
4. **Lightweight**: Minimal resource usage, no impact on main services
