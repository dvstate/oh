# Testing Guide

This guide covers how to run tests and write effective tests for the Odyssey Health Server.

## Prerequisites

> ⚠️ **Important**: You must install test dependencies before running tests. If you see `ModuleNotFoundError` errors when running pytest, this is the fix.

Install the test dependencies:

```bash
pip install -r tests/requirements.txt
```

This installs all required packages including:

- **pytest** - Test framework
- **pytest-asyncio** - Async test support
- **pytest-cov** - Coverage reporting
- **redis**, **pydantic**, **requests**, **websockets** - Project dependencies needed by tests

### Quick Start

```bash
# 1. Install dependencies (required first time)
pip install -r tests/requirements.txt

# 2. Run unit tests (default, fast, no external dependencies)
pytest tests/

# 3. Run ALL tests including integration (requires Redis)
docker compose up redis -d
pytest tests/ -m ""
```

---

## Test Categories

The test suite is organized into two categories:

### Unit Tests (185 tests)

Unit tests run by default and do **not** require external services. They use mocked Redis and other dependencies.

```bash
# Run unit tests only (default behavior)
pytest tests/
```

### Integration Tests (12 tests)

Integration tests require external services (Redis) to be running. They are **excluded by default** to enable fast local testing without Docker.

```bash
# Start Redis first
docker compose up redis -d

# Run ALL tests including integration
pytest tests/ -m ""

# Run ONLY integration tests
pytest tests/ -m integration
```

### Why This Separation?

| Scenario                      | Command                        | Tests Run      | Requirements  |
| ----------------------------- | ------------------------------ | -------------- | ------------- |
| Local development             | `pytest tests/`                | 185 unit tests | None          |
| Full test with infrastructure | `pytest tests/ -m ""`          | All 197 tests  | Redis         |
| CI/CD pipeline                | `pytest tests/ -m ""`          | All 197 tests  | Redis (in CI) |
| Integration only              | `pytest tests/ -m integration` | 12 integration | Redis         |

**Benefits:**

- **Fast feedback**: Unit tests complete in ~1 second
- **No false positives**: Integration tests don't silently skip
- **Explicit**: Tests are clearly marked with `@pytest.mark.integration`
- **CI-friendly**: Run all tests when infrastructure is available

---

## Running Tests

### Basic Commands

```bash
# Run all tests
pytest tests/

# Run with verbose output
pytest tests/ -v

# Run with very verbose output (shows individual test names)
pytest tests/ -vv
```

### Running Specific Tests

```bash
# Run a specific test file
pytest tests/test_jwt_auth.py

# Run tests in a specific directory
pytest tests/alerts/

# Run a specific test function
pytest tests/alerts/test_alert_engine.py::test_evaluate_rule_less_than

# Run a specific test class
pytest tests/alerts/test_alert_engine.py::TestAlertEngine
```

### Filtering Tests

```bash
# Run tests matching a pattern
pytest tests/ -k "alert"

# Run tests matching multiple patterns (OR)
pytest tests/ -k "alert or health"

# Run tests NOT matching a pattern
pytest tests/ -k "not integration"

# Combine patterns
pytest tests/ -k "alert and not integration"
```

### Debugging Options

```bash
# Stop on first failure
pytest tests/ -x

# Stop after N failures
pytest tests/ --maxfail=3

# Show print statements (disable output capture)
pytest tests/ -s

# Show local variables in tracebacks
pytest tests/ -l

# Enter debugger on failure
pytest tests/ --pdb

# Combination for debugging
pytest tests/ -vvs -x --pdb
```

### Parallel Execution

For faster test runs (requires `pytest-xdist`):

```bash
# Install pytest-xdist
pip install pytest-xdist

# Run tests in parallel (auto-detect CPU count)
pytest tests/ -n auto

# Run with specific number of workers
pytest tests/ -n 4
```

---

## Test Coverage

### Generating Coverage Reports

```bash
# Run with coverage for shared module
pytest tests/ --cov=shared

# Run with coverage for multiple modules
pytest tests/ --cov=shared --cov=services/odyssey-server/app

# Generate HTML coverage report
pytest tests/ --cov=shared --cov-report=html

# Generate terminal report with missing lines
pytest tests/ --cov=shared --cov-report=term-missing
```

### Viewing Coverage Reports

After running with `--cov-report=html`, open the report:

```bash
# Open coverage report in browser
open htmlcov/index.html  # macOS
xdg-open htmlcov/index.html  # Linux
```

---

## Test Structure

### Directory Layout

```
tests/
├── conftest.py              # Root fixtures (path setup)
├── requirements.txt         # Test dependencies
├── README.md                # Test scripts documentation
│
├── test_system.py           # System integration tests
├── test_jwt_auth.py         # JWT authentication tests
├── test_log_backup_manager.py
├── test_websocket_publish.py
│
├── alerts/                  # Alert system tests
│   ├── __init__.py
│   ├── conftest.py          # Alert-specific fixtures
│   ├── test_alert_engine.py
│   ├── test_alert_cache_service.py
│   ├── test_alert_state_service.py
│   └── test_alert_integration.py
│
├── data_management/         # Data management tests
│   ├── __init__.py
│   ├── conftest.py          # Data management fixtures
│   ├── test_archive_service.py
│   ├── test_influxdb_service.py
│   └── test_models.py
│
└── keys/                    # Test keys for JWT testing
    ├── data_simulator_private.pem
    └── data_simulator_public.pem
```

### Configuration Files

#### Root `conftest.py`

The root `tests/conftest.py` sets up the Python path so tests can import from `shared/` and `services/`:

```python
import sys
from pathlib import Path

# Add project root to Python path
project_root = Path(__file__).parent.parent
sys.path.insert(0, str(project_root))

# Also add services/odyssey-server for app imports
odyssey_server_path = project_root / "services" / "odyssey-server"
sys.path.insert(0, str(odyssey_server_path))
```

#### Feature `conftest.py`

Each test subdirectory can have its own `conftest.py` for feature-specific fixtures:

```python
# tests/alerts/conftest.py
import pytest
from shared.services import AlertEngine

@pytest.fixture
def alert_engine():
    """Provide a fresh AlertEngine instance for each test."""
    return AlertEngine()

@pytest.fixture
def sample_alert_rule():
    """Provide a sample alert rule for testing."""
    return {
        "id": "test-alert-001",
        "name": "Test Alert",
        "condition": "value > 100",
        "severity": "warning"
    }
```

---

## Writing Tests

### Basic Test Structure

```python
import pytest
from shared.services import HealthCheckEngine

def test_health_check_creation():
    """Test that health checks can be created."""
    engine = HealthCheckEngine()
    assert engine is not None

def test_health_check_evaluation():
    """Test health check evaluation logic."""
    engine = HealthCheckEngine()
    result = engine.evaluate(health_check_rule, sensor_data)
    assert result.status == "healthy"
```

### Using Fixtures

```python
import pytest

@pytest.fixture
def engine():
    """Create engine instance for tests."""
    return HealthCheckEngine()

@pytest.fixture
def sample_sensor_data():
    """Provide sample sensor data."""
    return {
        "SensorId": "engine_rpm",
        "Time": "2024-01-01T12:00:00Z",
        "Tags": {"uxv_id": "vehicle1"},
        "Fields": {"rpm": 3000}
    }

def test_with_fixtures(engine, sample_sensor_data):
    """Test using fixtures."""
    result = engine.process(sample_sensor_data)
    assert result is not None
```

### Testing Async Code

```python
import pytest
import asyncio

@pytest.mark.asyncio
async def test_async_operation():
    """Test async functionality."""
    result = await async_function()
    assert result == expected_value

@pytest.mark.asyncio
async def test_async_with_fixture(async_client):
    """Test async with fixtures."""
    response = await async_client.get("/health")
    assert response.status_code == 200
```

### Testing Exceptions

```python
import pytest
from shared.exceptions import ValidationError

def test_raises_on_invalid_input():
    """Test that invalid input raises an exception."""
    with pytest.raises(ValidationError):
        process_data(invalid_data)

def test_exception_message():
    """Test exception contains expected message."""
    with pytest.raises(ValidationError) as exc_info:
        process_data(invalid_data)
    assert "invalid format" in str(exc_info.value)
```

### Parameterized Tests

```python
import pytest

@pytest.mark.parametrize("input_value,expected", [
    (10, "low"),
    (50, "medium"),
    (90, "high"),
])
def test_categorize_value(input_value, expected):
    """Test value categorization with multiple inputs."""
    result = categorize(input_value)
    assert result == expected

@pytest.mark.parametrize("rule_type", ["LessThan", "GreaterThan", "EqualTo"])
def test_all_rule_types(rule_type):
    """Test all rule types work correctly."""
    rule = create_rule(rule_type)
    assert rule.evaluate(test_data) is not None
```

---

## Test Utilities

The `tests/` directory also contains utility scripts for manual testing and simulation:

### System Verification (`test_system.py`)

Comprehensive integration test that verifies all system components:

```bash
python tests/test_system.py
```

### Data Simulation (`simulate_data_publishers.py`)

Simulates sensor data publishing for load testing:

```bash
# Default: 10 sensors at 1 req/s
python tests/simulate_data_publishers.py

# High-throughput: 50 sensors at 10 req/s
python tests/simulate_data_publishers.py --sensors 50 --rate 10

# Stress test: 100 sensors at 100 req/s for 60 seconds
python tests/simulate_data_publishers.py --sensors 100 --rate 100 --duration 60
```

### Stream Monitoring (`tail_sensor_stream.py`)

WebSocket client for monitoring real-time sensor data:

```bash
# Connect to default server
python tests/tail_sensor_stream.py

# Connect to custom server
python tests/tail_sensor_stream.py ws://192.168.1.100:8000
```

See `tests/README.md` for more details on these utilities.

---

## Best Practices

### Test Naming

- Use descriptive names: `test_alert_triggers_when_threshold_exceeded`
- Follow pattern: `test_<what>_<condition>_<expected_outcome>`
- Group related tests in classes: `class TestAlertEngine:`

### Test Independence

- Each test should be independent and not rely on other tests
- Use fixtures for setup/teardown
- Clean up any created resources

### Test Organization

- Keep tests close to the code they test (mirrors `shared/` and `services/` structure)
- Use `conftest.py` for shared fixtures within a test directory
- Separate unit tests from integration tests

### Mocking External Services

```python
from unittest.mock import Mock, patch

@patch('shared.services.redis_client')
def test_with_mocked_redis(mock_redis):
    """Test with mocked Redis client."""
    mock_redis.get.return_value = '{"cached": "data"}'
    result = get_cached_data("key")
    assert result == {"cached": "data"}
```

---

## Continuous Integration

Tests are automatically run in the CI/CD pipeline. See `.gitlab-ci.yml` for the CI configuration.

### Running Tests Like CI

To run tests the same way CI does:

```bash
# Install dependencies
pip install -r tests/requirements.txt

# Run all tests with coverage
pytest tests/ --cov=shared --cov-report=term-missing -v
```
