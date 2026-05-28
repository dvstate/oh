# Odyssey Health Server

A distributed system for real-time sensor data processing, health monitoring, and alerting.

[![Pipeline Status](https://ccoe-gitlab.hii-tsd.com/uxs-dev-group/odyssey/Health/odyssey-health/badges/main/pipeline.svg)](https://ccoe-gitlab.hii-tsd.com/uxs-dev-group/odyssey/Health/odyssey-health/-/pipelines)

## 🚀 Quick Start

```bash
# Clone the repository
git clone git@ccoe-gitlab.hii-tsd.com:uxs-dev-group/odyssey/Health/odyssey-health.git
cd odyssey-health

# Start all services
./scripts/start-all-dev.sh

# Access the API
curl http://localhost:8000/system/health
```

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

## 🛠️ Development

```bash
# Start development environment
./scripts/start-all-dev.sh

# Run tests
pytest tests/

# Stop services
./scripts/stop-all-dev.sh
```

See [Development Guide](docs/development/README.md) for detailed instructions.

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on:

- Code style
- Testing requirements
- Documentation updates
- Merge request process

## 📄 License

Proprietary - HII Technical Solutions Division
