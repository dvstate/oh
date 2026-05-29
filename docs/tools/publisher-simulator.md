# Publisher Simulator

The Publisher Simulator is a standalone development and test tool for sending
simulated sensor data to a running Odyssey Server. It is useful for validating
missions, health checks, alerts, and Manager runtime displays without real
publisher hardware or external data feeds.

## Location

```text
apps/server/tools/publisher-simulator/
```

The simulator remains under `apps/server/tools` because it uses server-side
publisher concepts and talks directly to Odyssey Server. It is documented here
as a first-class tool because it is useful outside day-to-day server
development.

## What It Provides

- Web UI for configuring simulated publisher data.
- Mission import to generate simulator configuration from mission JSON.
- Editable sensor field values.
- Per-sensor enable/disable controls.
- Configurable publish rate.
- Save/load simulator configurations.
- Publishing status and error counts.

## Prerequisites

- Docker is running.
- The Odyssey Health development stack is running.
- Odyssey Server is reachable.

Start the stack from the repository root:

```sh
pnpm compose:up
```

## Run as a Docker Container

From the repository root:

```sh
cd apps/server/tools/publisher-simulator
./start.sh
```

Open:

```text
http://localhost:8080
```

Stop the simulator:

```sh
./stop.sh
```

The start script builds the simulator image, attaches the container to the
Odyssey Health Docker network, and points it at Odyssey Server by default.

## Environment Variables

| Variable             | Default                      | Meaning                        |
| -------------------- | ---------------------------- | ------------------------------ |
| `ODYSSEY_SERVER_URL` | `http://odyssey-server:8000` | Server URL from inside Docker. |
| `PORT`               | `8080`                       | Host port for simulator UI.    |
| `LOG_LEVEL`          | `DEBUG`                      | Simulator logging verbosity.   |

Examples:

```sh
PORT=8081 ./start.sh
ODYSSEY_SERVER_URL=http://odyssey-server:8000 LOG_LEVEL=INFO ./start.sh
```

## Run Directly With Python

Container mode is preferred for stack testing. Direct Python mode is useful for
debugging the simulator itself.

From `apps/server`:

```sh
PYTHONPATH=. python tools/publisher-simulator/simulator.py
```

The direct default server URL is `http://localhost:8000`.

## Basic Workflow

1. Start the Odyssey Health stack.
2. Start the Publisher Simulator.
3. Open `http://localhost:8080`.
4. Import a mission JSON file or create a simulator configuration.
5. Confirm the server URL.
6. Confirm the publisher ID matches the mission/server expectation.
7. Enable the sensors you want to publish.
8. Set the publish rate.
9. Start publishing.
10. Watch Manager active mission, health checks, and alerts.

## Mission Import

Mission import extracts publishers, sensors, tags, and fields from mission
JSON. This is the fastest way to build a simulator configuration that matches a
real mission.

Use the current sample mission when testing locally:

```text
examples/missions/sample-mission-2026-03-19.json
```

## Supported Field Types

- `int` / `integer`
- `float` / `double` / `number`
- `string` / `str`
- `bool` / `boolean`
- `array` / `list`

## Verifying Data Flow

Use Manager and server health together:

```sh
curl http://localhost:8000/system/health
pnpm integration:test
```

In Manager:

- Activate the mission you are testing.
- Confirm server status is reachable.
- Confirm health checks respond to simulated values.
- Confirm alerts appear when values cross thresholds.

## Troubleshooting

| Problem                     | Check                                                    |
| --------------------------- | -------------------------------------------------------- |
| Simulator UI does not load  | Confirm container is running and `PORT` is not in use.   |
| Cannot reach Odyssey Server | Use `http://odyssey-server:8000` in container mode.      |
| Auth/publisher failures     | Confirm publisher ID and server publisher config match.  |
| Manager shows no values     | Confirm mission is active and sensor/field IDs match.    |
| Health checks stay unknown  | Confirm fields used by rules are enabled and publishing. |

## Related Docs

- [Missions](../user/missions.md)
- [Active Mission](../user/active-mission.md)
- [Health Checks](../user/health-checks.md)
- [Docker Compose](../operator/docker-compose.md)
