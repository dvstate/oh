# Development Guide

This guide covers the development workflow and best practices for the Odyssey Health Server.

## Quick Links

- [Testing Guide](testing.md) - Running and writing tests
- [Updating Documentation](updating-documentation.md) - Documentation guidelines

---

## Project Structure

```
odyssey-health-server/
├── services/                    # Microservices
│   ├── odyssey-server/          # Main FastAPI server
│   │   ├── app/
│   │   │   ├── api/             # API routes organized by feature
│   │   │   ├── core/            # Configuration, dependencies, lifespan
│   │   │   ├── services/        # Business logic services
│   │   │   └── models/          # Data models
│   │   ├── config/              # JSON configuration files
│   │   └── main.py              # Application entry point
│   ├── health-check-worker/     # Health check processing worker
│   ├── influx-publisher/        # InfluxDB data publisher
│   └── system-health-monitor/   # System monitoring service
├── shared/                      # Shared code across services
│   ├── auth/                    # JWT authentication
│   ├── core/                    # Common utilities
│   ├── services/                # Shared services
│   └── utils/                   # Utility functions
├── tests/                       # Test suites
├── docs/                        # Documentation
└── scripts/                     # Development scripts
```

---

## Development Workflow

### 1. Start Development Environment

```bash
./scripts/start-all-dev.sh
```

This starts all services with hot-reload enabled.

### 2. Make Changes

Edit code in your preferred editor. FastAPI will auto-reload on changes.

### 3. Run Tests

```bash
# Run all tests
pytest tests/

# Run specific test file
pytest tests/alerts/test_alert_engine.py -v

# Run with coverage
pytest tests/ --cov=shared --cov-report=html
```

### 4. Check Logs

```bash
# View all logs
docker-compose logs -f

# View specific service
docker-compose logs -f odyssey-server
```

### 5. Stop Environment

```bash
./scripts/stop-all-dev.sh
```

---

## Adding New Features

### Adding an API Endpoint

1. **Create the module** in `services/odyssey-server/app/api/{feature}/`:

   ```
   {feature}/
   ├── __init__.py
   ├── router.py      # FastAPI router
   ├── service.py     # Business logic
   └── models.py      # Pydantic models (if needed)
   ```

2. **Register the router** in `app/api/router.py`:

   ```python
   from app.api.{feature}.router import router as feature_router
   api_router.include_router(feature_router)
   ```

3. **Add tests** in `tests/{feature}/`

4. **Update documentation** - See [Updating Documentation](updating-documentation.md)

### Adding a Shared Service

1. Create service in `shared/services/`
2. Export in `shared/services/__init__.py`
3. Add tests in `tests/`

---

## Testing

### Test Structure

```
tests/
├── conftest.py              # Shared fixtures
├── test_system.py           # System-wide tests
├── alerts/                  # Alert system tests
│   ├── conftest.py          # Alert-specific fixtures
│   ├── test_alert_engine.py
│   └── test_alert_integration.py
└── ...
```

### Writing Tests

```python
import pytest
from shared.services import HealthCheckEngine

@pytest.fixture
def engine():
    return HealthCheckEngine()

def test_health_check_evaluation(engine):
    result = engine.evaluate(health_check, sensor_data)
    assert result.status == HealthStatus.HEALTHY
```

### Running Tests

```bash
# All tests
pytest tests/

# With verbose output
pytest tests/ -v

# Stop on first failure
pytest tests/ -x

# Run tests matching pattern
pytest tests/ -k "test_alert"
```

---

## Code Style

### Python

- Follow PEP 8
- Use type hints
- Maximum line length: 100 characters
- Use descriptive names

### Formatting

Use black and isort for consistent formatting:

```bash
# Format code
black services/ shared/
isort services/ shared/
```

---

## Debugging

### View Server Logs

```bash
docker-compose logs -f odyssey-server
```

### Interactive Debugging

Add breakpoints in code:

```python
import pdb; pdb.set_trace()  # Python debugger
# or
breakpoint()  # Python 3.7+
```

### VS Code Debugging

Use the integrated debugger with the provided launch configurations.

---

## Common Tasks

### Reset Database

```bash
docker-compose down -v
docker-compose up -d
```

### Rebuild Containers

```bash
docker-compose build --no-cache
```

### Update Dependencies

1. Update `requirements.txt`
2. Rebuild containers: `docker-compose build`

---

## Troubleshooting

### Port Already in Use

```bash
# Find process using port
lsof -i :8000

# Kill process
kill -9 <PID>
```

### Container Won't Start

```bash
# Check logs
docker-compose logs odyssey-server

# Rebuild
docker-compose build odyssey-server
```

### Redis Connection Issues

```bash
# Check Redis is running
docker-compose ps redis

# Test connection
docker-compose exec redis redis-cli ping
```
