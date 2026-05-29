# Data Flow

This page describes the normal runtime flow from mission configuration to
publisher data and user-visible health state.

## Mission and Monitoring Flow

```mermaid
sequenceDiagram
    participant U as User
    participant M as Manager
    participant S as Odyssey Server
    participant P as Publisher
    participant W as Worker
    participant R as Redis

    U->>M: Create or import mission
    U->>M: Activate mission
    M->>S: Configure/query server mission state
    P->>S: Publish sensor data
    S->>R: Queue/cache sensor data
    R->>W: Deliver data for health evaluation
    W->>R: Store health-check results
    M->>S: Query health/server state
    M-->>U: Display active mission health
```

## Publisher Data Flow

```mermaid
flowchart LR
    Publisher[Publisher] -->|POST sensor data| Server[Odyssey Server]
    Server -->|Queue/cache| Redis[(Redis)]
    Redis --> Worker[Health Check Worker]
    Worker -->|Results| Redis
    Server -. Stream .-> InfluxPublisher[Influx Publisher]
    InfluxPublisher --> Influx[(InfluxDB)]
    Manager[Manager] -->|API queries| Server
    Manager -->|Display| User[User]
```

## Contract Flow

```mermaid
flowchart LR
    Schemas[JSON Schemas<br/>packages/contracts/schemas] --> Generator[Contract Generator]
    Generator --> TS[Generated TypeScript]
    Generator --> PY[Generated Python]
    TS --> Manager[Manager alignment]
    PY --> Server[Server alignment]
    Examples[Contract Examples] --> Check[contracts:check]
    Schemas --> Check
```

## Related Docs

- [Contracts and Schemas](../developer/contracts-and-schemas.md)
- [Missions](../user/missions.md)
- [Health Checks](../user/health-checks.md)
