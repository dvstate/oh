# Publisher Simulator

A web-based UI for simulating sensor data publishers for the Odyssey Health System. This tool allows developers to test the full health monitoring pipeline without access to real sensor systems.

## Features

- **Mission Import**: Generate simulation configuration from real mission files
- **Interactive Value Editing**: Change sensor values in real-time during simulation
- **Enable/Disable Sensors**: Selectively enable or disable individual sensors
- **Save/Load Configurations**: Persist simulation setups for reuse
- **Real-time Status**: Monitor publishing statistics and connection status
- **Configurable Rate**: Adjust publishing frequency from 0.1 Hz to 100 Hz

## Quick Start

### Using the start/stop scripts (recommended)

The simulator runs as a standalone Docker container on the same network as the main stack.

**Prerequisites:** The main Odyssey Health stack must be running first:

```bash
./scripts/start-all-dev.sh
```

Then start the simulator:

```bash
cd tools/publisher-simulator

# Build and start
./start.sh

# Stop the simulator
./stop.sh
```

The simulator will be available at **http://localhost:8080**

The start script:

- Checks that the `odyssey-health-network` exists (main stack must be running)
- Builds the Docker image from the project root
- Runs the container on `odyssey-health-network` so it can reach `odyssey-server` by name
- Does NOT interfere with the main stack containers

**Environment variables** (optional):

```bash
# Custom server URL
ODYSSEY_SERVER_URL=http://odyssey-server:8000 ./start.sh

# Custom port
PORT=8081 ./start.sh

# Custom log level
LOG_LEVEL=INFO ./start.sh
```

### Using Python directly

Run from the **project root directory**:

```bash
# From project root
PYTHONPATH=. python tools/publisher-simulator/simulator.py
```

This will:

1. Start a FastAPI server on port 8080
2. Automatically open your browser to the UI

## Usage

### 1. Import a Mission Configuration

1. Click **Import Mission** in the Configuration panel
2. Paste your mission JSON or drag and drop a `.json` file
3. Click **Import**

The simulator will extract all publishers and sensors from the mission and create editable entries for each.

### 2. Configure Sensors

For each sensor field, you can:

- **Enable/Disable**: Use the checkbox to include/exclude the sensor from publishing
- **Edit Value**: Directly edit the value in the input field
- **View Type**: See the field data type (int, float, bool, array, etc.)

### 3. Start Publishing

1. Set the **Server URL** (default: `http://localhost:8000`)
2. Set the **Publisher ID** (must match server configuration)
3. Adjust the **Publish Rate** as needed
4. Click **Start**

The simulator will continuously publish enabled sensor data at the configured rate.

### 4. Save Your Configuration

Click **Save** to persist your current configuration (sensor values, enabled states) for later use.

## Start/Stop Scripts

The recommended way to run the simulator is using the provided shell scripts.

### start.sh

Starts the Publisher Simulator with proper PYTHONPATH configuration.

```bash
./start.sh [OPTIONS]

Options:
  --port PORT        Port to bind to (default: 8080)
  --host HOST        Host to bind to (default: 127.0.0.1)
  --no-browser       Don't open browser automatically
  --background, -b   Run in background mode
  --help, -h         Show help message
```

**Examples:**

```bash
# Start in foreground (Ctrl+C to stop)
./start.sh

# Start in background with custom port
./start.sh --background --port 8081

# Start without opening browser
./start.sh --no-browser
```

### stop.sh

Stops the Publisher Simulator and cleans up all related processes.

```bash
./stop.sh
```

**Features:**

- Graceful shutdown using SIGTERM
- Falls back to SIGKILL after 5 seconds if needed
- Cleans up orphaned processes on port 8080
- Cleans up any hanging uvicorn worker processes
- Truncates large log files (>10MB)

### Environment Variables

Both scripts support the following environment variables:

```bash
# Set custom port
PORT=8081 ./start.sh

# Set custom host
HOST=0.0.0.0 ./start.sh
```

### Process Files

The scripts use these files for process management:

- `.simulator.pid` - Contains the process ID when running
- `.simulator.log` - Log output when running in background mode

## Python Command Line Options

If running Python directly (not recommended):

```bash
PYTHONPATH=. python tools/publisher-simulator/simulator.py [OPTIONS]

Options:
  --host TEXT        Host to bind to (default: 127.0.0.1)
  --port INTEGER     Port to bind to (default: 8080)
  --no-browser       Don't open browser automatically
```

## API Endpoints

The simulator exposes a REST API:

| Endpoint                          | Method | Description                |
| --------------------------------- | ------ | -------------------------- |
| `/`                               | GET    | Main UI                    |
| `/api/status`                     | GET    | Simulator status           |
| `/api/config`                     | GET    | Current configuration      |
| `/api/config`                     | PUT    | Update configuration       |
| `/api/config/files`               | GET    | List saved configs         |
| `/api/config/load`                | POST   | Load config from file      |
| `/api/config/save`                | POST   | Save config to file        |
| `/api/config/from-mission`        | POST   | Generate from mission JSON |
| `/api/publish/start`              | POST   | Start publishing           |
| `/api/publish/stop`               | POST   | Stop publishing            |
| `/api/sensors/{id}/enabled`       | PUT    | Toggle sensor              |
| `/api/sensors/{id}/field/{field}` | PUT    | Update field value         |

## Configuration File Format

```json
{
  "serverUrl": "http://localhost:8000",
  "publisherId": "data_simulator",
  "publishRateHz": 1.0,
  "sensors": [
    {
      "sensorId": "engine_001",
      "enabled": true,
      "tags": {
        "uxv_id": "vehicle_01"
      },
      "fields": [
        {
          "fieldId": "rpm",
          "value": 3450,
          "type": "float"
        }
      ]
    }
  ]
}
```

## Supported Field Types

- `int` / `integer` - Integer values
- `float` / `double` / `number` - Decimal values
- `string` / `str` - Text values
- `bool` / `boolean` - Toggle switches
- `array` / `list` - JSON array editor

## Tips

### Testing Alert Triggers

1. Import your mission with alert rules
2. Find the sensor/field that triggers the alert
3. Manually set the value above/below the threshold
4. Watch the Odyssey Health Manager for the alert to appear

### Testing Health Check Computations

1. Import your mission with health checks
2. Identify which sensor fields affect each health check
3. Adjust values to trigger different health statuses (HEALTHY → WARNING → CRITICAL)

### Simulating Sensor Failures

1. Disable a sensor that a health check depends on
2. The health check should eventually report UNKNOWN due to stale data

## Troubleshooting

### "Authentication Failed" Error

The publisher ID must be registered on the Odyssey Server with matching RSA keys:

1. Check `services/odyssey-server/config/publishers.json`
2. Ensure the publisher ID matches
3. Ensure the public key matches the one in `tools/keys/`

### "Connection Refused" Error

Ensure the Odyssey Server is running:

```bash
./scripts/start-all-dev.sh
```

### Sensors Not Appearing After Import

Ensure your mission JSON has the correct structure:

```json
{
  "id": "my-mission",
  "publishers": [
    {
      "id": "data_simulator",
      "sensors": [
        {
          "id": "sensor_001",
          "fields": [{ "id": "value", "type": "float" }]
        }
      ]
    }
  ]
}
```
