# User Troubleshooting

Use this page for common Manager and mission issues.

## Cannot Sign In

- Confirm you are using credentials for the current environment.
- Confirm Manager is reachable at `http://localhost:6500` in local development.
- Ask an administrator to confirm your user exists and is active.

## Mission Import Fails

- Confirm the file is valid JSON.
- Confirm the file uses current mission fields.
- Compare against `examples/missions/sample-mission-2026-03-19.json`.
- Check whether health checks reference real sensor fields.

## Active Mission Shows No Data

- Confirm the mission is active.
- Confirm Odyssey Server is reachable.
- Confirm publishers are running.
- Confirm publisher IDs, sensor IDs, and field IDs match the mission.
- Use the Publisher Simulator to send known-good test values.

## Health Checks Stay Unknown

- Confirm required sensor fields are present.
- Confirm data is recent.
- Confirm rules match field types.
- Confirm the server and Manager clocks are reasonable for timestamp checks.

## Alerts Do Not Appear

- Confirm alert or health-check rules are configured.
- Use the Publisher Simulator to drive values across warning or critical
  thresholds.
- Confirm the active mission is the mission you are testing.

## Related Docs

- [Missions](./missions.md)
- [Health Checks](./health-checks.md)
- [Publisher Simulator](../tools/publisher-simulator.md)
