# Missions

A mission is the primary configuration object in Odyssey Health. It describes
the servers, publishers, sensors, fields, dashboards, tags, and health checks
that make up a monitored operational scenario.

## Mission Contents

| Section       | Purpose                                                       |
| ------------- | ------------------------------------------------------------- |
| General       | Mission identity, name, description, and top-level metadata.  |
| Servers       | Odyssey Server instances involved in the mission.             |
| Publishers    | Data publishers expected to send sensor data.                 |
| Sensors       | Sensors exposed by publishers.                                |
| Fields        | Individual values on sensors, including type information.     |
| Tags          | Metadata used to group, identify, or filter sensors.          |
| Dashboards    | Manager display groupings for mission health and sensor data. |
| Health Checks | Rules that convert sensor values into health status.          |

## Creating a Mission

Use the Missions area in Manager to create a new mission. A valid mission should
include enough server, publisher, sensor, and field information for users to
understand what data should appear during runtime.

## Importing a Mission

Manager supports importing mission JSON. Imported files are validated before
they are accepted. Validation failures usually mean the file is missing required
fields, uses old schema fields, or contains values that do not match the current
contract.

Use the sample mission at `examples/missions/sample-mission-2026-03-19.json` as
a current example.

## Editing a Mission

When editing a mission, keep these relationships in mind:

- A publisher should have a stable publisher ID.
- Sensors should belong to the expected publisher.
- Fields should have explicit field IDs and supported types.
- Health checks should reference real sensor fields.
- Dashboards should group health information in a way users can scan quickly.

## Exporting a Mission

Exported missions are useful for review, backup, test fixtures, and simulator
configuration. The Publisher Simulator can import mission JSON and generate an
editable simulation setup from the publisher and sensor definitions.

## Troubleshooting Mission Validation

| Symptom                         | Likely Cause                                                |
| ------------------------------- | ----------------------------------------------------------- |
| Import fails immediately        | JSON is malformed or missing required mission fields.       |
| Health checks do not validate   | Rules reference missing sensors, fields, or invalid values. |
| Simulator has no sensors        | Mission lacks publisher/sensor/field definitions.           |
| Active mission has empty status | Mission is valid but publishers are not sending data.       |

## Related Docs

- [Health Checks](./health-checks.md)
- [Active Mission](./active-mission.md)
- [Publisher Simulator](../tools/publisher-simulator.md)
