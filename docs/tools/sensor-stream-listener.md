# Sensor Stream Listener

`tail_sensor_stream.py` is a WebSocket client that listens to Odyssey Server's
sensor stream and prints formatted sensor data as it arrives.

## Location

```text
apps/server/tools/tail_sensor_stream.py
```

## Prerequisites

- Odyssey Server is running.
- Server Python dependencies are installed with `pnpm server:install`.
- Run from `apps/server` so imports resolve cleanly.

## Quick Start

```sh
cd apps/server
PYTHONPATH=. python tools/tail_sensor_stream.py
```

## Custom Server

```sh
PYTHONPATH=. python tools/tail_sensor_stream.py ws://localhost:8000
PYTHONPATH=. python tools/tail_sensor_stream.py localhost:8000
PYTHONPATH=. python tools/tail_sensor_stream.py ws://192.168.1.100:8000
```

The script adds `ws://` automatically when only `host:port` is provided.

## Output

For each sensor message, the listener prints:

- Receive timestamp.
- Approximate latency from sensor timestamp.
- Sensor ID.
- Tags.
- Field values.

It also responds to server `PING` messages with `PONG`.

## Common Use

Run this listener while the [Publisher Simulator](./publisher-simulator.md) or
[Data Publisher Simulator](./data-publisher-simulator.md) is publishing. It
helps confirm that data is reaching Odyssey Server and being emitted on the
stream.

## Related Docs

- [Publisher Simulator](./publisher-simulator.md)
- [Data Publisher Simulator](./data-publisher-simulator.md)
- [Data Flow](../architecture/data-flow.md)
