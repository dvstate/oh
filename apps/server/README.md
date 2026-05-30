# Odyssey Health Server

Odyssey Health Server is the FastAPI-based runtime for sensor ingestion,
health-check processing, alerting, and time-series persistence.

## Quick Start

Run commands from the monorepo root:

```bash
pnpm server:dev:all
curl http://localhost:8000/system/health
pnpm server:dev:all:stop
```

Server development runs in Docker Compose with bind-mounted source code and
FastAPI reload. Redis, InfluxDB, the API, and workers run as containers while
normal Server API code edits are picked up without rebuilding the image.

**API Documentation**: http://localhost:8000/docs

## 📚 Documentation

| Section                                           | Description                         |
| ------------------------------------------------- | ----------------------------------- |
| [Getting Started](docs/getting-started/README.md) | Installation and quick start guide  |
| [Architecture](docs/architecture/README.md)       | System design and components        |
| [API Reference](docs/api/README.md)               | REST API documentation              |
| [Development](docs/development/README.md)         | Development workflow and guidelines |
| [Deployment](docs/deployment/README.md)           | Production deployment guide         |

📖 **[Full Documentation](docs/README.md)**

## 🏗️ Architecture

```
┌─────────────────┐     ┌─────────────────┐
│  Publishers     │     │    Managers     │
└────────┬────────┘     └────────┬────────┘
         │                       │
         ▼                       ▼
┌─────────────────────────────────────────┐
│           Odyssey Server (FastAPI)      │
│         http://localhost:8000           │
└────────────────┬────────────────────────┘
                 │
    ┌────────────┼────────────┐
    ▼            ▼            ▼
┌───────┐   ┌────────┐   ┌──────────┐
│ Redis │   │InfluxDB│   │ Workers  │
└───────┘   └────────┘   └──────────┘
```

### Components

- **Odyssey Server** - FastAPI application for API and WebSocket endpoints
- **Redis** - Message queue and caching
- **InfluxDB** - Time-series data storage
- **Health Check Workers** - Background health check processing
- **Influx Publisher** - Data persistence service
- **System Health Monitor** - Component monitoring

## 🔌 Key Features

- **Sensor Data Ingestion** - REST API for sensor data
- **Real-time Streaming** - WebSocket for live updates
- **Health Checks** - Rules-based health monitoring
- **Alerts** - Configurable alerting with state management
- **Data Management** - Archive, backup, and reset database
- **JWT Authentication** - Secure manager and publisher auth

## 📁 Project Structure

```
odyssey-health-server/
├── services/                  # Microservices
│   ├── odyssey-server/        # Main API server
│   ├── health-check-worker/   # Health check processor
│   ├── influx-publisher/      # InfluxDB writer
│   └── system-health-monitor/ # System monitor
├── shared/                    # Shared libraries
├── docs/                      # Documentation
├── tests/                     # Test suites
└── scripts/                   # Utility scripts
```

## Development

```bash
pnpm server:dev:all

pnpm server:test

pnpm server:dev:all:stop
```

See the root [Developer Getting Started](../../docs/developer/getting-started.md)
and [Commands](../../docs/developer/commands.md) docs for current workflows.

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on:

- Code style
- Testing requirements
- Documentation updates
- Merge request process

## 📄 License

Proprietary - HII Technical Solutions Division
