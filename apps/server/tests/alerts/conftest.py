"""
Pytest fixtures for alert system tests.
Provides common fixtures for unit tests (mocks) and integration tests (real Redis).
"""

from shared.core.redis_manager import RedisManager
from shared.services.alert_state_service import AlertStateService, MissionContext
from shared.services.alert_cache_service import AlertCacheService
from shared.services.alert_engine import AlertEngine
from shared.models import (
    SensorData, AlertRule, AlertTriggerCriteria, AlertSeverity,
    AlertRuleOperator, ActiveAlert, AlertEvent, AlertEventType,
    TriggerContributor, AlertTriggerResult
)

# Note: AlertRuleOperator is the correct enum for alert trigger criteria.
# It includes AGE_OLDER_THAN which requires access to sensor_data.Time.
# ConditionOperator is for health checks (pure value comparisons).
import pytest
import pytest_asyncio
import asyncio
from datetime import datetime, timezone, timedelta
from unittest.mock import AsyncMock, MagicMock, patch
from typing import Generator, AsyncGenerator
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
    return datetime(2026, 3, 3, 8, 0, 0, tzinfo=timezone.utc)


# =============================================================================
# Mock Redis Fixtures (for Unit Tests)
# =============================================================================

@pytest.fixture
def mock_redis_client():
    """Create a mock Redis client for unit testing."""
    mock = AsyncMock()

    # Set up default behavior for common operations
    mock.get = AsyncMock(return_value=None)
    mock.set = AsyncMock(return_value=True)
    mock.setex = AsyncMock(return_value=True)
    mock.delete = AsyncMock(return_value=1)
    mock.exists = AsyncMock(return_value=0)
    mock.keys = AsyncMock(return_value=[])
    mock.rpush = AsyncMock(return_value=1)
    mock.lpop = AsyncMock(return_value=None)
    mock.blpop = AsyncMock(return_value=None)
    mock.llen = AsyncMock(return_value=0)
    mock.ttl = AsyncMock(return_value=-2)
    mock.publish = AsyncMock(return_value=0)

    return mock


@pytest.fixture
def mock_redis_manager(mock_redis_client):
    """Create a mock RedisManager for unit testing."""
    mock_manager = MagicMock(spec=RedisManager)
    mock_manager.redis_client = mock_redis_client
    return mock_manager


# =============================================================================
# Real Redis Fixtures (for Integration Tests)
# =============================================================================

@pytest_asyncio.fixture
async def real_redis_manager():
    """
    Create a real RedisManager connected to Redis.
    Requires Redis to be running (docker-compose).

    Skips test if Redis is not available.

    Note: In devcontainers with docker-outside-of-docker, localhost doesn't
    reach the Docker host. We try host.docker.internal as a fallback.
    """
    import os

    # Try localhost first (normal Docker/native), then host.docker.internal (devcontainer)
    redis_urls = [
        os.getenv("REDIS_URL", "redis://localhost:6379"),
        "redis://host.docker.internal:6379",
    ]

    redis_manager = None
    last_error = None

    for redis_url in redis_urls:
        try:
            redis_manager = RedisManager(redis_url=redis_url)
            await redis_manager.connect()
            # Verify connection actually works by pinging Redis
            if await redis_manager.ping():
                break  # Success!
            else:
                await redis_manager.disconnect()
                redis_manager = None
        except Exception as e:
            last_error = e
            if redis_manager:
                try:
                    await redis_manager.disconnect()
                except Exception:
                    pass
                redis_manager = None

    if redis_manager is None:
        pytest.skip(f"Redis not available: {last_error}")

    try:
        yield redis_manager
    finally:
        # Clean up test data
        try:
            if redis_manager and redis_manager.redis_client:
                # Clean up any test alert keys
                keys = await redis_manager.redis_client.keys("alert:*:test_*")
                if keys:
                    await redis_manager.redis_client.delete(*keys)
                await redis_manager.disconnect()
        except Exception:
            pass


# =============================================================================
# Service Fixtures
# =============================================================================

@pytest.fixture
def alert_engine():
    """Create an AlertEngine instance for testing."""
    return AlertEngine()


@pytest.fixture
def alert_cache_service(mock_redis_manager):
    """Create an AlertCacheService with mocked Redis for unit testing."""
    return AlertCacheService(mock_redis_manager)


@pytest_asyncio.fixture
async def real_alert_cache_service(real_redis_manager):
    """Create an AlertCacheService with real Redis for integration testing."""
    return AlertCacheService(real_redis_manager)


@pytest.fixture
def alert_state_service(alert_cache_service):
    """Create an AlertStateService with mocked cache for unit testing."""
    return AlertStateService(alert_cache_service)


@pytest_asyncio.fixture
async def real_alert_state_service(real_alert_cache_service):
    """Create an AlertStateService with real Redis for integration testing."""
    return AlertStateService(real_alert_cache_service)


# =============================================================================
# Mission Context Fixtures
# =============================================================================

@pytest.fixture
def test_mission_context():
    """Create a test MissionContext."""
    return MissionContext(
        manager_id="test_manager",
        user_id="test_user",
        mission_id="test_mission"
    )


# =============================================================================
# Sample Data Fixtures
# =============================================================================

@pytest.fixture
def sample_sensor_data(fixed_time):
    """Create sample sensor data for testing."""
    return SensorData(
        SensorId="engine_temp",
        Time=fixed_time,
        Tags={"uxv_id": "vehicle1", "engine_id": "main"},
        Fields={"temperature": 98.5, "pressure": 45.2}
    )


@pytest.fixture
def high_temp_sensor_data(fixed_time):
    """Create sensor data with high temperature (should trigger alert)."""
    return SensorData(
        SensorId="engine_temp",
        Time=fixed_time,
        Tags={"uxv_id": "vehicle1", "engine_id": "main"},
        Fields={"temperature": 105.0, "pressure": 45.2}
    )


@pytest.fixture
def low_temp_sensor_data(fixed_time):
    """Create sensor data with low temperature (should not trigger alert)."""
    return SensorData(
        SensorId="engine_temp",
        Time=fixed_time,
        Tags={"uxv_id": "vehicle1", "engine_id": "main"},
        Fields={"temperature": 75.0, "pressure": 45.2}
    )


@pytest.fixture
def sample_alert_rule():
    """Create a sample alert rule for testing."""
    return AlertRule(
        id="engine_temp_critical",
        name="Engine Temperature Critical",
        description="Engine temperature exceeds safe limit",
        severity=AlertSeverity.CRITICAL,
        system="Engine Cooling System",
        message="Engine temperature is {value}°C (threshold: {threshold}°C)",
        triggerCriteria=[
            AlertTriggerCriteria(
                sensorId="engine_temp",
                fieldId="temperature",
                tagValues={"engine_id": "main"},
                rule=AlertRuleOperator.GREATER_THAN,
                threshold="95"
            )
        ],
        logicalOperator="OR",
        activationDelaySeconds=0,
        deactivationDelaySeconds=30,
        cooldownSeconds=60
    )


@pytest.fixture
def alert_rule_with_delay():
    """Create an alert rule with activation and deactivation delays."""
    return AlertRule(
        id="delayed_alert",
        name="Delayed Temperature Alert",
        description="Alert with delays for anti-flapping testing",
        severity=AlertSeverity.WARNING,
        system="Engine Cooling System",
        message="Temperature exceeded threshold",
        triggerCriteria=[
            AlertTriggerCriteria(
                sensorId="engine_temp",
                fieldId="temperature",
                tagValues={},
                rule=AlertRuleOperator.GREATER_THAN,
                threshold="95"
            )
        ],
        logicalOperator="OR",
        activationDelaySeconds=5,  # 5 second activation delay
        deactivationDelaySeconds=10,  # 10 second deactivation delay
        cooldownSeconds=30  # 30 second cooldown
    )


@pytest.fixture
def multi_criteria_and_rule():
    """Create an alert rule with multiple criteria using AND logic."""
    return AlertRule(
        id="multi_criteria_and",
        name="Multi-Criteria AND Alert",
        description="Alert requiring all criteria to match",
        severity=AlertSeverity.EMERGENCY,
        system="Engine System",
        message="Multiple thresholds exceeded: temp={value_0}, pressure={value_1}",
        triggerCriteria=[
            AlertTriggerCriteria(
                sensorId="engine_temp",
                fieldId="temperature",
                tagValues={},
                rule=AlertRuleOperator.GREATER_THAN,
                threshold="95"
            ),
            AlertTriggerCriteria(
                sensorId="engine_temp",
                fieldId="pressure",
                tagValues={},
                rule=AlertRuleOperator.GREATER_THAN,
                threshold="50"
            )
        ],
        logicalOperator="AND",
        activationDelaySeconds=0,
        deactivationDelaySeconds=0,
        cooldownSeconds=0
    )


@pytest.fixture
def multi_criteria_or_rule():
    """Create an alert rule with multiple criteria using OR logic."""
    return AlertRule(
        id="multi_criteria_or",
        name="Multi-Criteria OR Alert",
        description="Alert requiring any criteria to match",
        severity=AlertSeverity.WARNING,
        system="Engine System",
        message="Threshold exceeded: {value} > {threshold}",
        triggerCriteria=[
            AlertTriggerCriteria(
                sensorId="engine_temp",
                fieldId="temperature",
                tagValues={},
                rule=AlertRuleOperator.GREATER_THAN,
                threshold="95"
            ),
            AlertTriggerCriteria(
                sensorId="engine_temp",
                fieldId="pressure",
                tagValues={},
                rule=AlertRuleOperator.GREATER_THAN,
                threshold="50"
            )
        ],
        logicalOperator="OR",
        activationDelaySeconds=0,
        deactivationDelaySeconds=0,
        cooldownSeconds=0
    )


@pytest.fixture
def sample_active_alert(fixed_time, test_mission_context):
    """Create a sample active alert for testing."""
    return ActiveAlert(
        alert_id="engine_temp_critical",
        name="Engine Temperature Critical",
        severity=AlertSeverity.CRITICAL,
        system="Engine Cooling System",
        message="Engine temperature is 105°C (threshold: 95°C)",
        triggered_at=fixed_time,
        last_evaluated_at=fixed_time,
        trigger_contributors=[
            TriggerContributor(
                sensor_id="engine_temp",
                field_id="temperature",
                value=105.0,
                threshold="95",
                timestamp=fixed_time
            )
        ],
        logical_operator="OR",
        manager_id=test_mission_context.manager_id,
        user_id=test_mission_context.user_id,
        mission_id=test_mission_context.mission_id
    )


@pytest.fixture
def sample_alert_event(sample_active_alert, fixed_time, sample_sensor_data):
    """Create a sample alert event for testing."""
    return AlertEvent(
        event_type=AlertEventType.ACTIVATED,
        alert=sample_active_alert,
        timestamp=fixed_time,
        sensor_data=sample_sensor_data
    )


# =============================================================================
# Alert Rules for Different Operators
# =============================================================================

@pytest.fixture
def less_than_rule():
    """Alert rule using LessThan operator."""
    return AlertRule(
        id="low_pressure_alert",
        name="Low Pressure Alert",
        description="Pressure below minimum",
        severity=AlertSeverity.WARNING,
        system="Hydraulic System",
        message="Pressure is {value} PSI (min: {threshold} PSI)",
        triggerCriteria=[
            AlertTriggerCriteria(
                sensorId="hydraulic",
                fieldId="pressure",
                tagValues={},
                rule=AlertRuleOperator.LESS_THAN,
                threshold="30"
            )
        ],
        logicalOperator="OR",
        activationDelaySeconds=0,
        deactivationDelaySeconds=0,
        cooldownSeconds=0
    )


@pytest.fixture
def equal_to_rule():
    """Alert rule using EqualTo operator."""
    return AlertRule(
        id="status_error_alert",
        name="Status Error Alert",
        description="Status equals error",
        severity=AlertSeverity.CRITICAL,
        system="Control System",
        message="Status is {value}",
        triggerCriteria=[
            AlertTriggerCriteria(
                sensorId="control",
                fieldId="status",
                tagValues={},
                rule=AlertRuleOperator.EQUAL_TO,
                threshold="error"
            )
        ],
        logicalOperator="OR",
        activationDelaySeconds=0,
        deactivationDelaySeconds=0,
        cooldownSeconds=0
    )


@pytest.fixture
def not_equal_to_rule():
    """Alert rule using NotEqualTo operator."""
    return AlertRule(
        id="status_not_ok_alert",
        name="Status Not OK Alert",
        description="Status is not OK",
        severity=AlertSeverity.INFO,
        system="Control System",
        message="Status is {value} (expected: {threshold})",
        triggerCriteria=[
            AlertTriggerCriteria(
                sensorId="control",
                fieldId="status",
                tagValues={},
                rule=AlertRuleOperator.NOT_EQUAL_TO,
                threshold="OK"
            )
        ],
        logicalOperator="OR",
        activationDelaySeconds=0,
        deactivationDelaySeconds=0,
        cooldownSeconds=0
    )
