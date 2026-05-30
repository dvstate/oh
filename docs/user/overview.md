# User Overview

Odyssey Health helps users monitor mission health across servers, publishers,
sensors, dashboards, and alerts.

Most users work in Odyssey Health Manager, the browser application. Manager is
the control and visibility surface. Odyssey Server is the runtime service that
receives publisher data, performs health evaluations according to mission settings,
and provides the database and all backend services.

## Core Concepts

| Concept        | Meaning                                                                  |
| -------------- | ------------------------------------------------------------------------ |
| Manager        | Browser application for configuring missions and viewing health state.   |
| Odyssey Server | Runtime service that receives publisher data and exposes server health.  |
| Mission        | Configuration describing servers, publishers, sensors, fields, and UI.   |
| Active Mission | Each Manager User can have only one Active Mission being processed.      |
| Publisher      | A data source that sends sensor readings to an Odyssey Server.           |
| Sensor         | A named source of measurements from a publisher.                         |
| Field          | A measured value on a sensor, such as temperature, status, or voltage.   |
| Health Check   | A rules-based definition that converts sensor values into health status. |
| Alert          | A user-visible condition that needs attention.                           |

## Common Workflows

1. Sign in to Manager.
2. Create or import a mission.
3. Configure servers, publishers, sensors, fields, dashboards, and health
   checks.
4. Activate the mission.
5. Confirm publishers are sending data to the expected Odyssey Server.
6. Watch active mission status, health checks, and alerts.
7. Use Manager tools when deeper inspection is needed.

## Related Docs

- [Manager Overview](./manager-overview.md)
- [Odyssey Server Overview](./server-overview.md)
- [Missions](./missions.md)
- [Active Mission](./active-mission.md)
- [Health Checks](./health-checks.md)
