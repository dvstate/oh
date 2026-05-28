# System Architecture

The Odyssey Health Server is a distributed system for real-time sensor data processing, health monitoring, and alerting.

## Architecture Overview

```mermaid
flowchart TB
    subgraph Clients
        M[Odyssey Manager]
        P[Data Publishers]
    end

    subgraph "Odyssey Health Server"
        API[Odyssey Server<br/>FastAPI]
        R[(Redis)]
        I[(InfluxDB)]
        HW[Health Check<br/>Workers]
        IP[Influx<br/>Publisher]
        SHM[System Health<br/>Monitor]
    end

    P -->|Sensor Data| API
    M <-->|REST/WebSocket| API
    API --> R
    R --> HW
    HW --> R
    R --> IP
    IP --> I
    SHM --> R
    API --> I
```

---

## Components

### Odyssey Server (Main API)

The central FastAPI application handling:

- **Sensor data ingestion** via REST API
- **WebSocket streaming** for real-time data distribution
- **Health check queries** and alert management
- **Data management** (archives, database operations)
- **Authentication** (JWT validation for managers/publishers)

**Port**: 8000

### Redis

Message broker and caching layer:

- **Sensor data queue** - Buffering incoming sensor data
- **Health check results cache** - Fast access to latest results
- **Alert state storage** - Active alerts and acknowledgments
- **Pub/Sub** - Real-time notifications

### InfluxDB

Time-series database for:

- **Sensor data persistence** - Historical data storage
- **Data queries** - Time-range queries for analysis
- **Archiving** - Data export and backup

**Port**: 8087

### Health Check Worker

Background workers that:

- Subscribe to sensor data from Redis
- Evaluate health check rules
- Store results in Redis cache
- Process alerts based on thresholds

**Scalable**: Multiple workers can run in parallel

### Influx Publisher

Subscribes to sensor data stream and writes to InfluxDB for long-term storage.

### System Health Monitor

Monitors health of all system components and reports status.

**[Detailed Documentation →](system-health-monitor.md)**

---

## Data Flow

### Sensor Data Ingestion

```mermaid
sequenceDiagram
    participant P as Publisher
    participant API as Odyssey Server
    participant R as Redis
    participant W as Worker
    participant I as InfluxDB

    P->>API: POST /sensors
    API->>R: Publish to queue
    API-->>P: 200 OK
    R->>W: Deliver message
    W->>W: Evaluate health checks
    W->>R: Store results
    R->>I: (via Influx Publisher)
```

### Health Check Evaluation

```mermaid
flowchart LR
    SD[Sensor Data] --> HCE[Health Check Engine]
    HC[Health Check Rules] --> HCE
    HCE --> Result[Health Status]
    Result --> Cache[Redis Cache]
    Result --> Alert[Alert Engine]
```

---

## Health Check System

Health checks evaluate sensor data against defined rules:

```json
{
  "id": "engine-temp-check",
  "name": "Engine Temperature",
  "rules": [
    {
      "status": "CRITICAL",
      "conditions": [
        {
          "sensor_id": "engine_temp",
          "field": "temperature",
          "operator": "GreaterThan",
          "value": 100
        }
      ]
    }
  ],
  "default_status": "HEALTHY"
}
```

**Evaluation Strategies**:

- `FIRST_MATCH` - Returns first matching rule
- `WORST` - Returns worst status from all matching rules

**Status Levels**: HEALTHY → DEGRADED → WARNING → CRITICAL → UNKNOWN

---

## Alert System

Alerts are triggered when health checks enter specific states:

```mermaid
stateDiagram-v2
    [*] --> INACTIVE
    INACTIVE --> PENDING_ACTIVATION: Condition met
    PENDING_ACTIVATION --> ACTIVE: Delay passed
    PENDING_ACTIVATION --> INACTIVE: Condition cleared
    ACTIVE --> PENDING_DEACTIVATION: Condition cleared
    PENDING_DEACTIVATION --> INACTIVE: Delay passed
    PENDING_DEACTIVATION --> ACTIVE: Condition met again
```

**Features**:

- Activation/deactivation delays (debouncing)
- Severity levels: Info, Warning, Critical, Emergency
- Acknowledgment support
- Mission-scoped processing

---

## Authentication

### JWT-Based Auth

Two types of clients:

1. **Publishers** - Send sensor data
2. **Managers** - Query data, manage system

Each has RSA key pairs:

- Private key held by client
- Public key registered with server

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server

    C->>C: Sign JWT with private key
    C->>S: Request + JWT
    S->>S: Verify with public key
    S-->>C: Response
```

---

## Scalability

### Horizontal Scaling

- **Health Check Workers**: Deploy multiple instances
- **Odyssey Server**: Can run multiple instances behind load balancer
- **Redis**: Supports clustering
- **InfluxDB**: Supports clustering (Enterprise)

### Performance Considerations

- Redis caching minimizes database hits
- Async processing with FastAPI
- Background tasks for long operations (archiving)
- WebSocket for efficient real-time updates

---

## Related Documentation

- [Server Architecture Details](../odyssey-health-server-architecture.md)
- [Manager Architecture](../odyssey-health-manager-architecture.md)
- [API Reference](../api/README.md)
- [Deployment Guide](../deployment/README.md)
