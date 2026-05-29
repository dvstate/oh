# Data Publisher Simulator

`simulate_data_publishers.py` is a command-line tool that continuously sends
randomized sensor data to Odyssey Server. Use it for quick load testing,
throughput checks, and non-interactive publisher simulation.

## Location

```text
apps/server/tools/simulate_data_publishers.py
```

## Prerequisites

- Odyssey Server is running.
- Server Python dependencies are installed with `pnpm server:install`.
- Run from `apps/server` so imports resolve cleanly.

## Quick Start

```sh
cd apps/server
PYTHONPATH=. python tools/simulate_data_publishers.py
```

## Common Scenarios

```sh
# 10 sensors at 1 request/second with small value changes
PYTHONPATH=. python tools/simulate_data_publishers.py

# 50 sensors at 10 requests/second
PYTHONPATH=. python tools/simulate_data_publishers.py --sensors 50 --rate 10

# 100 sensors at 100 requests/second for 60 seconds
PYTHONPATH=. python tools/simulate_data_publishers.py --sensors 100 --rate 100 --duration 60

# Send to a remote or non-default server
PYTHONPATH=. python tools/simulate_data_publishers.py --server http://192.168.1.100:8000
```

## Options

| Option                 | Purpose                                               |
| ---------------------- | ----------------------------------------------------- |
| `--server`, `-s`       | Odyssey Server URL. Default: `http://localhost:8000`. |
| `--publisher-id`, `-p` | Publisher ID. Default: `data_simulator`.              |
| `--key-path`, `-k`     | RSA private key path. Auto-generated if omitted.      |
| `--sensors`, `-n`      | Number of unique sensors. Default: `10`.              |
| `--rate`, `-r`         | Requests per second. Default: `1.0`.                  |
| `--increment`, `-i`    | Maximum percentage change per update.                 |
| `--duration`, `-d`     | Duration in seconds. Default: run until stopped.      |

## Generated Sensor Families

- Engine: RPM, temperature, oil pressure.
- System: CPU, memory, disk usage.
- Navigation: latitude, longitude, altitude, speed.
- Battery: voltage, current, charge percentage.
- Environmental: air temperature, humidity, pressure.

## Related Docs

- [Publisher Simulator](./publisher-simulator.md)
- [Sensor Stream Listener](./sensor-stream-listener.md)
- [Odyssey Server Overview](../user/server-overview.md)
