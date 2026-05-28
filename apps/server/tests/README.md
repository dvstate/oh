# Odyssey Health Tests

This directory contains automated tests for the Odyssey Health distributed monitoring system.

## Test Structure

```
tests/
├── conftest.py              # Shared pytest fixtures
├── requirements.txt         # Test dependencies
├── alerts/                  # Alert system tests
│   ├── conftest.py
│   ├── test_alert_cache_service.py
│   ├── test_alert_engine.py
│   ├── test_alert_integration.py
│   └── test_alert_state_service.py
├── data_management/         # Data management tests
│   ├── conftest.py
│   ├── test_archive_service.py
│   ├── test_influxdb_service.py
│   └── test_models.py
├── test_jwt_auth.py         # JWT authentication tests
├── test_log_backup_manager.py
├── test_system.py           # System integration tests
└── test_websocket_publish.py
```

## Running Tests

### Run All Tests

```bash
pytest tests/
```

### Run Specific Test File

```bash
pytest tests/test_system.py
pytest tests/alerts/test_alert_engine.py
```

### Run with Coverage

```bash
pytest tests/ --cov=shared --cov=services --cov-report=html
```

### Run with Verbose Output

```bash
pytest tests/ -v
```

## Test Categories

### Unit Tests

Tests individual components in isolation with mocked dependencies.

```bash
pytest tests/ -m "not integration"
```

### Integration Tests

Tests that require running services (Redis, InfluxDB, etc.).

```bash
pytest tests/ -m "integration"
```

## Development Tools

Development and testing utilities have been moved to the `tools/` directory:

- **Publisher Simulator**: Web-based UI for simulating sensor data publishers
- **Stream Listener**: Real-time sensor data viewer
- **Data Publisher**: Command-line stress testing tool

See [tools/README.md](../tools/README.md) for details.

## Prerequisites

Install test dependencies:

```bash
pip install -r tests/requirements.txt
```

## Running the Odyssey Health System

Before running integration tests, ensure the system is running:

```bash
# Start all services
./scripts/start-all-dev.sh

# Check service status
docker compose ps
```

## Writing Tests

### Fixtures

Common fixtures are defined in `conftest.py`:

- `mock_redis` - Mock Redis client
- `mock_influx_client` - Mock InfluxDB client
- `sample_sensor_data` - Sample sensor data for testing

### Test Patterns

```python
import pytest

class TestMyFeature:
    """Tests for MyFeature"""

    def test_basic_functionality(self, mock_redis):
        """Test that basic functionality works"""
        # Arrange
        ...

        # Act
        result = my_feature.do_something()

        # Assert
        assert result == expected

    @pytest.mark.integration
    def test_with_real_services(self):
        """Integration test with real services"""
        ...
```

## Test Markers

- `@pytest.mark.integration` - Requires running services
- `@pytest.mark.slow` - Long-running tests
- `@pytest.mark.asyncio` - Async tests
