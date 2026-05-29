# Health Checks

Health checks convert sensor values into operational status. Odyssey Health uses
rules-based health checks for mission health.

## Basic Model

A health check contains:

- A target sensor field.
- One or more conditions.
- Operators such as equality, comparison, or threshold checks.
- A logical operator when multiple conditions are used.
- A resulting health status.

Health checks should be written so users can understand why a status is healthy,
warning, critical, or unknown.

## Status Meanings

| Status   | Meaning                                                           |
| -------- | ----------------------------------------------------------------- |
| Healthy  | Values are within expected operating bounds.                      |
| Warning  | Values are outside normal bounds but not immediately critical.    |
| Critical | Values indicate a serious operational issue.                      |
| Unknown  | Required data is missing, stale, invalid, or cannot be evaluated. |

## Good Health-Check Practices

- Use field IDs that clearly match mission sensor fields.
- Prefer explicit thresholds over ambiguous descriptions.
- Group related checks into health-check groups.
- Test warning and critical boundaries with the Publisher Simulator.
- Treat unknown status as actionable when data should be present.

## Example Scenarios

| Scenario                    | Example Rule                                             |
| --------------------------- | -------------------------------------------------------- |
| Temperature warning         | Temperature is greater than a warning threshold.         |
| Battery critical            | Charge percentage is below a critical threshold.         |
| Connectivity unknown        | Required sensor field has not updated recently.          |
| System resource degradation | CPU or memory usage exceeds configured operating bounds. |

## Testing Health Checks

Use the [Publisher Simulator](../tools/publisher-simulator.md) to import a
mission, adjust sensor values, and observe how Manager displays status changes.

## Related Docs

- [Missions](./missions.md)
- [Active Mission](./active-mission.md)
