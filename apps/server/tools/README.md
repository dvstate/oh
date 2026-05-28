# Odyssey Health Development Tools

This directory contains development and testing tools for the Odyssey Health distributed monitoring system.

## Available Tools

### 1. Publisher Simulator (`publisher-simulator/`)

A web-based UI for simulating sensor data publishers. Allows you to:

- Load mission configuration files to generate simulation configs
- Enable/disable individual sensors
- Manually edit published values in real-time
- Save and load simulation configurations

**Usage:**

```bash
cd tools/publisher-simulator

# Start in foreground (Ctrl+C to stop)
./start.sh

# Or start in background
./start.sh --background

# Stop the simulator
./stop.sh

# Custom port
./start.sh --port 8081

# Opens browser to http://localhost:8080
```

See [publisher-simulator/README.md](publisher-simulator/README.md) for detailed documentation.

---

### 2. Sensor Stream Listener (`tail_sensor_stream.py`)

WebSocket client that connects to the Odyssey Server and displays real-time sensor data.

**Usage (from project root):**

```bash
# Connect to default server (localhost:8000)
PYTHONPATH=. python3 tools/tail_sensor_stream.py

# Connect to custom server
PYTHONPATH=. python3 tools/tail_sensor_stream.py ws://192.168.1.100:8000
PYTHONPATH=. python3 tools/tail_sensor_stream.py localhost:8000

# Show help
PYTHONPATH=. python3 tools/tail_sensor_stream.py --help
```

**Features:**

- Real-time sensor data display
- Latency calculation and monitoring
- PING/PONG response handling
- Formatted output with timestamps
- Connection status monitoring

---

### 3. Data Publisher Simulator (`simulate_data_publishers.py`)

Command-line sensor data publisher that continuously sends randomized sensor data to the Odyssey Health Server.

**Usage (from project root):**

```bash
# Default: 10 sensors at 1 req/s with ±5% value changes
PYTHONPATH=. python3 tools/simulate_data_publishers.py

# High-throughput test: 50 sensors at 10 req/s
PYTHONPATH=. python3 tools/simulate_data_publishers.py --sensors 50 --rate 10

# Stress test: 100 sensors at 100 req/s for 60 seconds
PYTHONPATH=. python3 tools/simulate_data_publishers.py --sensors 100 --rate 100 --duration 60

# Custom server URL
PYTHONPATH=. python3 tools/simulate_data_publishers.py --server http://192.168.1.100:8000

# Show help and all options
PYTHONPATH=. python3 tools/simulate_data_publishers.py --help
```

**Configuration Options:**

- `--server, -s`: Odyssey Server URL (default: http://localhost:8000)
- `--publisher-id, -p`: Publisher ID for authentication (default: data_simulator)
- `--key-path, -k`: Path to RSA private key file (auto-generated if not specified)
- `--sensors, -n`: Number of unique sensors to simulate (default: 10)
- `--rate, -r`: Publishing rate in requests per second (default: 1.0)
- `--increment, -i`: Maximum percentage change per update (default: 5.0%)
- `--duration, -d`: Duration in seconds to run (default: infinite)

**Sensor Types Generated:**

- **Engine**: RPM, temperature, oil pressure
- **System**: CPU percent, memory percent, disk usage
- **Navigation**: GPS coordinates, altitude, speed
- **Battery**: Voltage, current, charge percentage
- **Environmental**: Air temperature, humidity, pressure

---

## Directory Structure

```
tools/
├── README.md                    # This file
├── simulate_data_publishers.py  # CLI data publisher
├── tail_sensor_stream.py        # Sensor stream listener
├── keys/                        # RSA keys for publisher authentication
│   ├── data_simulator_private.pem
│   └── data_simulator_public.pem
└── publisher-simulator/         # Web-based publisher simulator
    ├── start.sh                 # Start script (recommended)
    ├── stop.sh                  # Stop script (clean shutdown)
    ├── simulator.py             # FastAPI backend
    ├── static/                  # Frontend assets
    │   ├── index.html
    │   └── app.js
    ├── configs/                 # Saved simulation configs
    └── README.md
```

## Prerequisites

Make sure you have the project dependencies installed:

```bash
pip install -r tests/requirements.txt
```

## Running the Odyssey Health System

Before running any tools, ensure the Odyssey Health system is running:

```bash
# Start all services
./scripts/start-all-dev.sh

# Or manually with docker compose
docker compose up -d

# Check service status
docker compose ps
```

## Common Workflows

All tools should be run from the **project root directory** with `PYTHONPATH=.`

### Development Testing with Web UI

Use the Publisher Simulator for interactive testing:

```bash
PYTHONPATH=. python tools/publisher-simulator/simulator.py
```

Then:

1. Import your mission configuration file
2. Enable the sensors you want to test
3. Adjust values manually to trigger alerts/health check changes
4. Monitor the Odyssey Health Manager UI for results

### Load Testing

```bash
# Start high-rate sensor publishing
PYTHONPATH=. python3 tools/simulate_data_publishers.py --sensors 50 --rate 20 --duration 300

# In another terminal, monitor the stream
PYTHONPATH=. python3 tools/tail_sensor_stream.py
```

### Stress Testing

```bash
# Maximum throughput test
PYTHONPATH=. python3 tools/simulate_data_publishers.py --sensors 100 --rate 100 --duration 60
```
