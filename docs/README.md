# Odyssey Health Documentation

This documentation is organized by audience. Start with the section that
matches what you are trying to do.

## User Documentation

For people using Odyssey Health Manager in the browser.

- [User Overview](./user/overview.md)
- [Manager Overview](./user/manager-overview.md)
- [Odyssey Server Overview](./user/server-overview.md)
- [Missions](./user/missions.md)
- [Active Mission](./user/active-mission.md)
- [Health Checks](./user/health-checks.md)
- [Admin and Settings](./user/admin.md)
- [Manager Tools](./user/tools.md)
- [User Troubleshooting](./user/troubleshooting.md)

## Operator Documentation

For people running, configuring, monitoring, or supporting Odyssey Health.

- [Operator Overview](./operator/overview.md)
- [Docker Compose](./operator/docker-compose.md)
- [Configuration](./operator/configuration.md)
- [Services and Ports](./operator/services-and-ports.md)
- [Health and Monitoring](./operator/health-and-monitoring.md)
- [Operator Troubleshooting](./operator/troubleshooting.md)

## Developer Documentation

For people changing code, tests, contracts, or infrastructure.

- [Developer Overview](./developer/overview.md)
- [Getting Started](./developer/getting-started.md)
- [Repository Map](./developer/repository-map.md)
- [Commands](./developer/commands.md)
- [Devcontainer](./developer/devcontainer.md)
- [Testing](./developer/testing.md)
- [Contracts and Schemas](./developer/contracts-and-schemas.md)
- [Generated Files](./developer/generated-files.md)
- [Linting and Formatting](./developer/lint-format.md)
- [Server API](./developer/server-api.md)
- [Versioning](./developer/versioning.md)
- [Contributing](./developer/contributing.md)

## Architecture Documentation

For system design, runtime topology, Mermaid diagrams, and data flow.

- [Architecture Overview](./architecture/overview.md)
- [Runtime Topology](./architecture/runtime-topology.md)
- [Data Flow](./architecture/data-flow.md)
- [Manager Architecture](./architecture/manager-architecture.md)
- [Server Architecture](./architecture/server-architecture.md)
- [System Health Monitor](./architecture/system-health-monitor.md)

## Tool Documentation

For standalone test/debug tools and verification harnesses.

- [Tools Overview](./tools/README.md)
- [Publisher Simulator](./tools/publisher-simulator.md)
- [Data Publisher Simulator](./tools/data-publisher-simulator.md)
- [Sensor Stream Listener](./tools/sensor-stream-listener.md)
- [Integration Tests](./tools/integration-tests.md)
- [Browser Tests](./tools/browser-tests.md)

## Documentation Rules

- Current operating instructions belong in these docs.
- Historical context belongs in Git history, issue trackers, or release notes,
  not in primary reader-facing documentation.
- Generated files are documented as generated and should not be edited by hand.
- Cross-app data contracts are documented from `packages/contracts`.
