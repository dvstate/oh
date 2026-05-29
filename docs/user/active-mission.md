# Active Mission

The active mission is the mission currently selected for runtime monitoring.
Manager uses the active mission to show relevant servers, dashboards, health
checks, and runtime status.

## Activating a Mission

Before activating a mission:

- Confirm the mission validates successfully.
- Confirm the mission includes the expected Odyssey Server entries.
- Confirm publishers and sensors match the data sources that will publish.
- Confirm health checks reference valid sensor fields.

After activation, Manager can display mission-specific health state and
operational views.

## Deactivating a Mission

Deactivate the mission when the operational scenario is complete, when switching
to another mission, or when the mission configuration needs significant changes.

## Expected Runtime Flow

```text
Mission selected in Manager
        |
        v
Mission activated
        |
        v
Publishers send data to Odyssey Server
        |
        v
Manager displays mission health and alerts
```

## Common Problems

| Problem                      | Check                                                        |
| ---------------------------- | ------------------------------------------------------------ |
| No active mission appears    | Confirm a mission was selected and activation completed.     |
| Server status is unreachable | Check Odyssey Server container/service health and URL.       |
| Health checks remain unknown | Confirm publisher data is arriving and fields match rules.   |
| Values look stale            | Confirm publisher rate, server connectivity, and timestamps. |

## Related Docs

- [Missions](./missions.md)
- [Odyssey Server Overview](./server-overview.md)
- [Publisher Simulator](../tools/publisher-simulator.md)
