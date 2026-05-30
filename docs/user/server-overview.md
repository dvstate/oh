# Odyssey Server Overview

Odyssey Health Server is the runtime service that receives data from publishers,
performs health check evaulations, archives and distributes data, and provides
backend services. Users usually interact with it through Manager,
but understanding the server role makes mission configuration and
troubleshooting much easier.

## What Odyssey Server Does

Odyssey Server:

- Receives sensor data from configured publishers.
- Exposes health and administrative API endpoints.
- Provides runtime state that Manager can inspect.
- Supports workers and publishers that process or forward health data.
- Participates in active mission workflows.

The server is separate from Manager. Manager is the control and visibility
surface; Odyssey Server is the runtime data receiver and service endpoint.

## System Flow

```text
Real Publisher or Publisher Simulator
        |
        v
Odyssey Server
        |
        v
Health state, sensor data, alerts, and service status
        |
        v
Odyssey Health Manager
        |
        v
User monitors the active mission
```

## How Servers Relate to Missions

A mission describes the servers, publishers, sensors, fields, dashboards, and
health checks expected for an operational scenario. Server entries in a mission
tell Manager and users which Odyssey Server instances matter for the mission.

Publisher and sensor definitions describe the data expected to arrive at those
servers. Health checks then interpret the sensor fields into operational status.

## Common Server States

| State                        | Meaning                                                        |
| ---------------------------- | -------------------------------------------------------------- |
| Reachable                    | Manager or tooling can connect to the server API.              |
| Unreachable                  | The server is down, misconfigured, or blocked by networking.   |
| Publisher data missing       | The server is reachable, but expected publishers are silent.   |
| Invalid publisher payload    | A publisher is sending data that does not match expectations.  |
| Stale sensor data            | Data was received previously but has not updated recently.     |
| Health-check status degraded | Incoming values are causing warning or critical health states. |

## What Users Can Configure

Users configure server-related behavior primarily through missions and Manager
administration screens:

- Mission server entries.
- Publisher identities and expected sensors.
- Sensor fields and tags.
- Health checks that reference publisher data.
- Manager-side server connection settings where exposed.

Operators configure deployment-level details such as ports, service
environment, credentials, volumes, and container networking.

## Related Docs

- [Missions](./missions.md)
- [Active Mission](./active-mission.md)
- [Health Checks](./health-checks.md)
- [Services and Ports](../operator/services-and-ports.md)
