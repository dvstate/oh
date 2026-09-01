# Health Checks

Health checks convert sensor values into operational status. Odyssey Health uses
rules-based health checks for mission health.

## Basic Model

A health check contains:

- A target sensor field.
- One or more conditions.
- Operators such as equality, comparison, or threshold checks.
- Optional measurements over recent sensor history.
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
- Use measured values when brief spikes, dips, trends, or noisy samples matter
  more than the latest value alone.
- Group related checks into health-check groups.
- Test warning and critical boundaries with the Publisher Simulator.
- Treat unknown status as actionable when data should be present.

## Measurements

By default, a condition compares against the latest reported sensor value. A
condition can instead compare against a derived measurement over a recent time
window.

Supported measurements:

| Measurement     | Meaning                                                |
| --------------- | ------------------------------------------------------ |
| Rolling average | Average of numeric samples in the window.              |
| Rate of change  | Newest minus oldest numeric value, normalized by time. |
| Minimum         | Lowest numeric value in the window.                    |
| Maximum         | Highest numeric value in the window.                   |
| Delta           | Newest numeric value minus oldest numeric value.       |
| Sample count    | Number of scalar samples in the window.                |

Example rolling average condition:

```json
{
  "sensorId": "system_stats",
  "fieldId": "cpu_percent",
  "operator": "GreaterThanOrEqual",
  "value": 90,
  "measurement": {
    "type": "ROLLING_AVERAGE",
    "windowSeconds": 300
  }
}
```

Example rate-of-change condition:

```json
{
  "sensorId": "engine",
  "fieldId": "temperature",
  "operator": "GreaterThan",
  "value": 12,
  "measurement": {
    "type": "RATE_OF_CHANGE",
    "windowSeconds": 60,
    "rateUnit": "PER_MINUTE"
  }
}
```

`stalenessThresholdSeconds` remains separate from measurements. Measurements
define the value to compare; staleness defines when the underlying data is too
old to trust, which results in `UNKNOWN`.

## Example Scenarios

| Scenario                    | Example Rule                                                 |
| --------------------------- | ------------------------------------------------------------ |
| Temperature warning         | Latest temperature is greater than a warning threshold.      |
| Battery critical            | Minimum voltage over five minutes dropped below a threshold. |
| Connectivity unknown        | Required sensor field has not updated recently.              |
| System resource degradation | Five-minute average CPU exceeds configured operating bounds. |
| Rapid heating               | Temperature rate of change exceeds a per-minute threshold.   |

## Testing Health Checks

Use the [Publisher Simulator](../tools/publisher-simulator.md) to import a
mission, adjust sensor values, and observe how Manager displays status changes.

## Related Docs

- [Missions](./missions.md)
- [Active Mission](./active-mission.md)
