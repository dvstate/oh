# Architecture Overview

Odyssey Health is organized around two deployable applications, a shared
contract package, root infrastructure, and full-system test tooling.

## System Model

```mermaid
flowchart LR
    User[User Browser] --> Manager[Odyssey Health Manager]
    Manager --> Server[Odyssey Server]
    Publisher[Real Publisher or Simulator] --> Server
    Server --> Redis[(Redis)]
    Server --> Influx[(InfluxDB)]
    Redis --> Worker[Health Check Worker]
    Server --> Monitor[System Health Monitor]
    Contracts[packages/contracts] -.-> Manager
    Contracts -.-> Server
```

## Major Boundaries

| Boundary               | Responsibility                                               |
| ---------------------- | ------------------------------------------------------------ |
| Odyssey Health Manager | Browser UI, Manager backend API, auth, missions, settings.   |
| Odyssey Health Server  | Publisher ingestion, server APIs, workers, runtime services. |
| Contracts              | Canonical cross-app JSON Schema contracts.                   |
| Infrastructure         | Compose, Dockerfiles, runtime wiring.                        |
| Integration            | API and browser smoke tests against a running stack.         |

## Architecture Docs

- [Runtime Topology](./runtime-topology.md)
- [Data Flow](./data-flow.md)
- [Manager Architecture](./manager-architecture.md)
- [Server Architecture](./server-architecture.md)
- [System Health Monitor](./system-health-monitor.md)
