# Getting Started with Odyssey Health Server

This guide will help you get the Odyssey Health Server running quickly.

## Prerequisites

- **Docker** and **Docker Compose** (required)
- **Python 3.11+** (for local development)
- **VS Code** with Dev Containers extension (recommended)

---

## Quick Start

### Option 1: Docker Compose (Recommended)

The fastest way to get started is using Docker Compose:

```bash
# Clone the repository
git clone git@ccoe-gitlab.hii-tsd.com:uxs-dev-group/odyssey/Health/odyssey-health.git
cd odyssey-health

# Start all services in development mode
./scripts/start-all-dev.sh
```

This starts:

- **Odyssey Server** on `http://localhost:8000`
- **Redis** for caching and message queuing
- **InfluxDB** on `http://localhost:8087`
- **Health Check Workers** (2 replicas)
- **Influx Publisher** for data persistence
- **System Health Monitor**

### Option 2: VS Code Dev Container

For the best development experience:

1. Open the project in VS Code
2. Press `Ctrl+Shift+P` and select "Dev Containers: Reopen in Container"
3. Wait for the container to build
4. Run `./scripts/start-all-dev.sh` in the terminal

---

## Verify Installation

### Check Server Health

```bash
curl http://localhost:8000/system/health
```

Expected response:

```json
{
  "status": "healthy",
  "timestamp": "2026-04-21T18:00:00Z"
}
```

### Access API Documentation

Open your browser to:

- **Swagger UI**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc

---

## Configuration

### Environment Variables

Key configuration options are set via environment variables. The most important ones:

| Variable                | Description                     | Default                  |
| ----------------------- | ------------------------------- | ------------------------ |
| `REDIS_URL`             | Redis connection URL            | `redis://localhost:6379` |
| `INFLUXDB_URL`          | InfluxDB connection URL         | `http://localhost:8087`  |
| `INFLUXDB_TOKEN`        | InfluxDB authentication token   | (none)                   |
| `LOG_LEVEL`             | Logging verbosity               | `INFO`                   |
| `ADMIN_BOOTSTRAP_TOKEN` | Token for initial manager setup | (none)                   |

See [Environment Variables Reference](../deployment/environment-variables.md) for the complete list.

### Configuration Files

Manager and publisher configurations are stored in JSON files:

```
services/odyssey-server/config/
├── managers.json      # Authorized manager public keys
└── publishers.json    # Authorized publisher public keys
```

---

## First Steps

### 1. Bootstrap a Manager (First Time Only)

If this is a fresh installation, you need to bootstrap the first manager:

```bash
curl -X POST http://localhost:8000/admin/bootstrap \
  -H "Content-Type: application/json" \
  -H "X-Bootstrap-Token: ODYSSEY" \
  -d '{
    "id": "manager",
    "name": "Primary Manager",
    "publicKey": "-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----"
  }'
```

### 2. Publish Sensor Data

```bash
curl -X POST http://localhost:8000/sensors \
  -H "Content-Type: application/json" \
  -d '{
    "SensorId": "engine_rpm",
    "Time": "2026-04-21T18:00:00Z",
    "Tags": {"engine_id": "port"},
    "Fields": {"rpm": 3500}
  }'
```

### 3. Subscribe to Data Stream

Connect to the WebSocket stream to receive real-time sensor data:

```bash
websocat ws://localhost:8000/stream
```

---

## Stopping Services

```bash
# Stop all services
./scripts/stop-all-dev.sh

# Or with docker-compose directly
docker-compose down
```

---

## Next Steps

- [Architecture Overview](../architecture/README.md) - Understand how the system works
- [API Reference](../api/README.md) - Explore available endpoints
- [Development Guide](../development/README.md) - Set up for development
