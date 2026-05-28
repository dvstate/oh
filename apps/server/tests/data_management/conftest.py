"""
Pytest fixtures for Data Management API tests.
Provides mock fixtures for InfluxDB, Redis, and service instances.
"""

from shared.core.redis_manager import RedisManager
import pytest
import pytest_asyncio
from datetime import datetime, timezone, timedelta
from unittest.mock import AsyncMock, MagicMock, patch
from pathlib import Path
import tempfile
import json
import sys
import os

# Add project root to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))


# =============================================================================
# Time Helpers
# =============================================================================

def utc_now() -> datetime:
    """Get current UTC datetime with timezone info"""
    return datetime.now(timezone.utc)


@pytest.fixture
def fixed_time():
    """Fixture that returns a fixed datetime for consistent testing."""
    return datetime(2026, 4, 21, 12, 0, 0, tzinfo=timezone.utc)


# =============================================================================
# Mock InfluxDB Fixtures
# =============================================================================

@pytest.fixture
def mock_influxdb_health():
    """Mock InfluxDB health response."""
    health = MagicMock()
    health.status = "pass"
    health.version = "2.7.0"
    return health


@pytest.fixture
def mock_influxdb_query_api():
    """Mock InfluxDB query API."""
    query_api = MagicMock()

    # Default empty response
    query_api.query.return_value = []

    return query_api


@pytest.fixture
def mock_influxdb_bucket():
    """Mock InfluxDB bucket info."""
    bucket = MagicMock()
    bucket.name = "odyssey"
    bucket.retention_rules = [MagicMock(every_seconds=0)]  # Infinite retention
    return bucket


@pytest.fixture
def mock_influxdb_buckets_api(mock_influxdb_bucket):
    """Mock InfluxDB buckets API."""
    buckets_api = MagicMock()
    buckets_api.find_bucket_by_name.return_value = mock_influxdb_bucket
    return buckets_api


@pytest.fixture
def mock_influxdb_delete_api():
    """Mock InfluxDB delete API."""
    delete_api = MagicMock()
    delete_api.delete.return_value = None
    return delete_api


@pytest.fixture
def mock_influxdb_client(mock_influxdb_health, mock_influxdb_query_api,
                         mock_influxdb_buckets_api, mock_influxdb_delete_api):
    """Create a fully mocked InfluxDB client."""
    client = MagicMock()
    client.health.return_value = mock_influxdb_health
    client.query_api.return_value = mock_influxdb_query_api
    client.buckets_api.return_value = mock_influxdb_buckets_api
    client.delete_api.return_value = mock_influxdb_delete_api
    return client


# =============================================================================
# Mock Redis Fixtures
# =============================================================================

@pytest.fixture
def mock_redis_client():
    """Create a mock Redis client for unit testing."""
    mock = AsyncMock()

    # In-memory storage for testing
    _storage = {}
    _sorted_sets = {}

    async def mock_get(key):
        return _storage.get(key)

    async def mock_set(key, value, ex=None):
        _storage[key] = value
        return True

    async def mock_delete(*keys):
        deleted = 0
        for key in keys:
            if key in _storage:
                del _storage[key]
                deleted += 1
        return deleted

    async def mock_zadd(key, mapping):
        if key not in _sorted_sets:
            _sorted_sets[key] = {}
        _sorted_sets[key].update(mapping)
        return len(mapping)

    async def mock_zrevrange(key, start, stop):
        if key not in _sorted_sets:
            return []
        items = sorted(_sorted_sets[key].items(),
                       key=lambda x: x[1], reverse=True)
        if stop == -1:
            stop = len(items)
        else:
            stop = stop + 1
        return [k for k, v in items[start:stop]]

    async def mock_zrem(key, *members):
        if key not in _sorted_sets:
            return 0
        removed = 0
        for member in members:
            if member in _sorted_sets[key]:
                del _sorted_sets[key][member]
                removed += 1
        return removed

    mock.get = AsyncMock(side_effect=mock_get)
    mock.set = AsyncMock(side_effect=mock_set)
    mock.delete = AsyncMock(side_effect=mock_delete)
    mock.zadd = AsyncMock(side_effect=mock_zadd)
    mock.zrevrange = AsyncMock(side_effect=mock_zrevrange)
    mock.zrem = AsyncMock(side_effect=mock_zrem)

    # Store references for tests to access
    mock._storage = _storage
    mock._sorted_sets = _sorted_sets

    return mock


@pytest.fixture
def mock_redis_manager(mock_redis_client):
    """Create a mock RedisManager for unit testing."""
    mock_manager = MagicMock(spec=RedisManager)
    mock_manager.redis_client = mock_redis_client
    return mock_manager


# =============================================================================
# InfluxDB Service Fixtures
# =============================================================================

@pytest.fixture
def influxdb_service(mock_influxdb_client):
    """Create an InfluxDBService with mocked client."""
    # Import here to avoid circular imports
    sys.path.insert(0, os.path.join(os.path.dirname(__file__),
                    '..', '..', 'services', 'odyssey-server'))

    from app.api.data_management.service import InfluxDBService

    service = InfluxDBService(
        influxdb_url="http://localhost:8086",
        influxdb_token="test-token",
        influxdb_org="test-org",
        influxdb_bucket="test-bucket"
    )
    service._client = mock_influxdb_client

    return service


# =============================================================================
# Archive Service Fixtures
# =============================================================================

@pytest.fixture
def temp_archive_path():
    """Create a temporary directory for archive storage."""
    with tempfile.TemporaryDirectory() as tmpdir:
        yield tmpdir


@pytest.fixture
def archive_service(mock_redis_manager, influxdb_service, temp_archive_path):
    """Create an ArchiveService with mocked dependencies."""
    sys.path.insert(0, os.path.join(os.path.dirname(__file__),
                    '..', '..', 'services', 'odyssey-server'))

    from app.api.data_management.service import ArchiveService

    service = ArchiveService(
        redis_manager=mock_redis_manager,
        influxdb_service=influxdb_service,
        archive_path=temp_archive_path
    )

    return service


# =============================================================================
# Sample Data Fixtures
# =============================================================================

@pytest.fixture
def sample_measurements():
    """Sample measurement data for testing."""
    return [
        {"name": "engine_temp", "record_count": 1000},
        {"name": "cpu_stats", "record_count": 5000},
        {"name": "gps_position", "record_count": 2000}
    ]


@pytest.fixture
def sample_influx_records(fixed_time):
    """Sample InfluxDB records for testing."""
    return [
        {
            "time": fixed_time.isoformat(),
            "measurement": "engine_temp",
            "field": "temperature",
            "value": 95.5,
            "tags": {"engine_id": "main"}
        },
        {
            "time": (fixed_time - timedelta(minutes=1)).isoformat(),
            "measurement": "engine_temp",
            "field": "temperature",
            "value": 94.2,
            "tags": {"engine_id": "main"}
        }
    ]


@pytest.fixture
def sample_archive_request():
    """Sample archive request for testing."""
    sys.path.insert(0, os.path.join(os.path.dirname(__file__),
                    '..', '..', 'services', 'odyssey-server'))

    from app.api.data_management.models import ArchiveRequest, CompressionType

    return ArchiveRequest(
        archive_name="test_archive",
        compression=CompressionType.GZIP,
        include_measurements=None,
        time_range=None
    )


@pytest.fixture
def sample_archive_request_filtered():
    """Sample archive request with filters."""
    sys.path.insert(0, os.path.join(os.path.dirname(__file__),
                    '..', '..', 'services', 'odyssey-server'))

    from app.api.data_management.models import ArchiveRequest, CompressionType, TimeRange

    return ArchiveRequest(
        archive_name="filtered_archive",
        compression=CompressionType.ZIP,
        include_measurements=["engine_temp", "cpu_stats"],
        time_range=TimeRange(
            start=datetime(2026, 1, 1, tzinfo=timezone.utc),
            stop=datetime(2026, 4, 1, tzinfo=timezone.utc)
        )
    )
