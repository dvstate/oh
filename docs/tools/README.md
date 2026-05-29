# Tool Documentation

Tool docs cover standalone utilities and verification harnesses used to test,
debug, or demonstrate Odyssey Health behavior.

## Available Tool Docs

- [Publisher Simulator](./publisher-simulator.md)
- [Data Publisher Simulator](./data-publisher-simulator.md)
- [Sensor Stream Listener](./sensor-stream-listener.md)
- [Integration Tests](./integration-tests.md)
- [Browser Tests](./browser-tests.md)

## Tool Categories

| Category          | Purpose                                          |
| ----------------- | ------------------------------------------------ |
| Publisher tools   | Generate or inspect publisher/sensor data.       |
| Integration tests | Verify full-system API behavior against a stack. |
| Browser tests     | Verify Manager workflows through a browser.      |

## Tool Location Rule

Server-specific tools live under `apps/server/tools` because they depend on
server-side publisher models, authentication helpers, or runtime assumptions.
Top-level docs still describe them because QA, demos, support, and operators
may use them.
