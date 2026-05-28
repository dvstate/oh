"""
Integration tests for the alert system.
Tests the full alert flow with real Redis.
Requires Redis to be running (via docker-compose).
"""

from shared.core.redis_manager import RedisManager
from shared.services.alert_state_service import AlertStateService, AlertState, MissionContext
from shared.services.alert_cache_service import AlertCacheService
from shared.services.alert_engine import AlertEngine
from shared.models import (
    SensorData, AlertRule, AlertTriggerCriteria, AlertSeverity,
    AlertRuleOperator, ActiveAlert, TriggerContributor, AlertTriggerResult,
    AlertEvent, AlertEventType
)
import pytest
import asyncio
import json
from datetime import datetime, timezone, timedelta
import sys
import os

# Add project root to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))


# Integration test fixtures with unique test scoping
@pytest.fixture
def integration_mission_context():
    """Create a unique mission context for integration tests."""
    import uuid
    unique_id = str(uuid.uuid4())[:8]
    return MissionContext(
        manager_id=f"test_manager_{unique_id}",
        user_id=f"test_user_{unique_id}",
        mission_id=f"test_mission_{unique_id}"
    )


@pytest.fixture
def integration_alert_rule():
    """Create an alert rule for integration testing."""
    return AlertRule(
        id="integration_test_alert",
        name="Integration Test Alert",
        description="Alert for integration testing",
        severity=AlertSeverity.WARNING,
        system="Test System",
        message="Temperature is {value}°C (threshold: {threshold}°C)",
        triggerCriteria=[
            AlertTriggerCriteria(
                sensorId="test_sensor",
                fieldId="temperature",
                tagValues={},
                rule=AlertRuleOperator.GREATER_THAN,
                threshold="100"
            )
        ],
        logicalOperator="OR",
        activationDelaySeconds=0,
        deactivationDelaySeconds=0,
        cooldownSeconds=5
    )


@pytest.fixture
def integration_alert_rule_with_delays():
    """Create an alert rule with delays for anti-flapping testing."""
    return AlertRule(
        id="delayed_test_alert",
        name="Delayed Test Alert",
        description="Alert with delays for anti-flapping testing",
        severity=AlertSeverity.CRITICAL,
        system="Test System",
        message="Temperature exceeded",
        triggerCriteria=[
            AlertTriggerCriteria(
                sensorId="test_sensor",
                fieldId="temperature",
                tagValues={},
                rule=AlertRuleOperator.GREATER_THAN,
                threshold="100"
            )
        ],
        logicalOperator="OR",
        activationDelaySeconds=2,  # 2 second activation delay
        deactivationDelaySeconds=2,  # 2 second deactivation delay
        cooldownSeconds=3
    )


@pytest.mark.integration
class TestAlertIntegrationActivation:
    """Integration tests for alert activation flow."""

    @pytest.mark.asyncio
    async def test_full_alert_activation_flow(
        self, real_redis_manager, integration_mission_context, integration_alert_rule
    ):
        """Test complete alert activation from sensor data to active alert."""
        # Create services
        cache_service = AlertCacheService(real_redis_manager)
        state_service = AlertStateService(cache_service)
        engine = AlertEngine()

        # Create triggering sensor data
        sensor_data = SensorData(
            SensorId="test_sensor",
            Time=datetime.now(timezone.utc),
            Tags={},
            Fields={"temperature": 105.0}
        )

        # Evaluate alert rule
        trigger_result = engine.evaluate_alert(
            integration_alert_rule, sensor_data)
        assert trigger_result is not None
        assert trigger_result.triggered is True

        # Process trigger through state service
        state_change = await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, sensor_data
        )

        # Should have activated
        assert state_change is not None
        assert state_change.new_state == AlertState.ACTIVE
        assert state_change.event is not None
        assert state_change.event.event_type == AlertEventType.ACTIVATED

        # Verify alert is stored in Redis
        active_alert = await cache_service.get_active_alert(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id,
            integration_alert_rule.id
        )

        assert active_alert is not None
        assert active_alert.alert_id == integration_alert_rule.id
        assert active_alert.severity == AlertSeverity.WARNING

        # Cleanup
        await cache_service.clear_all_alert_data_for_mission(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id
        )

    @pytest.mark.asyncio
    async def test_alert_deactivation_flow(
        self, real_redis_manager, integration_mission_context, integration_alert_rule
    ):
        """Test alert deactivation when condition clears."""
        cache_service = AlertCacheService(real_redis_manager)
        state_service = AlertStateService(cache_service)
        engine = AlertEngine()

        # First, activate the alert
        high_temp_data = SensorData(
            SensorId="test_sensor",
            Time=datetime.now(timezone.utc),
            Tags={},
            Fields={"temperature": 105.0}
        )

        trigger_result = engine.evaluate_alert(
            integration_alert_rule, high_temp_data)
        await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, high_temp_data
        )

        # Verify activated
        active_alert = await cache_service.get_active_alert(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id,
            integration_alert_rule.id
        )
        assert active_alert is not None

        # Now send normal data (should deactivate since deactivationDelay=0)
        normal_temp_data = SensorData(
            SensorId="test_sensor",
            Time=datetime.now(timezone.utc),
            Tags={},
            Fields={"temperature": 90.0}
        )

        trigger_result = engine.evaluate_alert(
            integration_alert_rule, normal_temp_data)
        state_change = await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, normal_temp_data
        )

        # Should have deactivated
        assert state_change is not None
        assert state_change.new_state == AlertState.INACTIVE
        assert state_change.event.event_type == AlertEventType.DEACTIVATED

        # Verify alert is removed from Redis
        active_alert = await cache_service.get_active_alert(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id,
            integration_alert_rule.id
        )
        assert active_alert is None

        # Verify cooldown is set
        in_cooldown = await cache_service.is_in_cooldown(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id,
            integration_alert_rule.id
        )
        assert in_cooldown is True

        # Cleanup
        await cache_service.clear_all_alert_data_for_mission(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id
        )


@pytest.mark.integration
class TestAlertIntegrationAntiFlapping:
    """Integration tests for anti-flapping behavior."""

    @pytest.mark.asyncio
    async def test_cooldown_prevents_reactivation(
        self, real_redis_manager, integration_mission_context, integration_alert_rule
    ):
        """Test that cooldown prevents alert reactivation."""
        cache_service = AlertCacheService(real_redis_manager)
        state_service = AlertStateService(cache_service)
        engine = AlertEngine()

        # Activate then deactivate to enter cooldown
        high_temp_data = SensorData(
            SensorId="test_sensor",
            Time=datetime.now(timezone.utc),
            Tags={},
            Fields={"temperature": 105.0}
        )

        trigger_result = engine.evaluate_alert(
            integration_alert_rule, high_temp_data)
        await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, high_temp_data
        )

        # Deactivate
        normal_temp_data = SensorData(
            SensorId="test_sensor",
            Time=datetime.now(timezone.utc),
            Tags={},
            Fields={"temperature": 90.0}
        )

        trigger_result = engine.evaluate_alert(
            integration_alert_rule, normal_temp_data)
        await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, normal_temp_data
        )

        # Verify in cooldown
        in_cooldown = await cache_service.is_in_cooldown(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id,
            integration_alert_rule.id
        )
        assert in_cooldown is True

        # Try to reactivate (should be blocked)
        trigger_result = engine.evaluate_alert(
            integration_alert_rule, high_temp_data)
        state_change = await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, high_temp_data
        )

        # Should return None (blocked by cooldown)
        assert state_change is None

        # Verify alert is still not active
        active_alert = await cache_service.get_active_alert(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id,
            integration_alert_rule.id
        )
        assert active_alert is None

        # Cleanup
        await cache_service.clear_all_alert_data_for_mission(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id
        )

    @pytest.mark.asyncio
    async def test_activation_delay_prevents_immediate_activation(
        self, real_redis_manager, integration_mission_context, integration_alert_rule_with_delays
    ):
        """Test that activation delay prevents immediate alert activation."""
        cache_service = AlertCacheService(real_redis_manager)
        state_service = AlertStateService(cache_service)
        engine = AlertEngine()

        # Send triggering data
        high_temp_data = SensorData(
            SensorId="test_sensor",
            Time=datetime.now(timezone.utc),
            Tags={},
            Fields={"temperature": 105.0}
        )

        trigger_result = engine.evaluate_alert(
            integration_alert_rule_with_delays, high_temp_data)
        state_change = await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, high_temp_data
        )

        # Should be in pending activation, not active
        assert state_change is not None
        assert state_change.new_state == AlertState.PENDING_ACTIVATION

        # Verify not active yet
        active_alert = await cache_service.get_active_alert(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id,
            integration_alert_rule_with_delays.id
        )
        assert active_alert is None

        # Verify pending activation is set
        pending = await cache_service.get_pending_activation(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id,
            integration_alert_rule_with_delays.id
        )
        assert pending is not None

        # Cleanup
        await cache_service.clear_all_alert_data_for_mission(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id
        )

    @pytest.mark.asyncio
    async def test_activation_delay_elapsed_activates_alert(
        self, real_redis_manager, integration_mission_context, integration_alert_rule_with_delays
    ):
        """Test that alert activates after activation delay elapses."""
        cache_service = AlertCacheService(real_redis_manager)
        state_service = AlertStateService(cache_service)
        engine = AlertEngine()

        # Send triggering data (starts pending activation)
        high_temp_data = SensorData(
            SensorId="test_sensor",
            Time=datetime.now(timezone.utc),
            Tags={},
            Fields={"temperature": 105.0}
        )

        trigger_result = engine.evaluate_alert(
            integration_alert_rule_with_delays, high_temp_data)
        await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, high_temp_data
        )

        # Wait for activation delay to elapse (2 seconds + buffer)
        await asyncio.sleep(2.5)

        # Send another triggering data point
        trigger_result = engine.evaluate_alert(
            integration_alert_rule_with_delays, high_temp_data)
        state_change = await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, high_temp_data
        )

        # Should now be active
        assert state_change is not None
        assert state_change.new_state == AlertState.ACTIVE

        # Cleanup
        await cache_service.clear_all_alert_data_for_mission(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id
        )

    @pytest.mark.asyncio
    async def test_condition_clearing_cancels_pending_activation(
        self, real_redis_manager, integration_mission_context, integration_alert_rule_with_delays
    ):
        """Test that clearing condition before delay cancels pending activation."""
        cache_service = AlertCacheService(real_redis_manager)
        state_service = AlertStateService(cache_service)
        engine = AlertEngine()

        # Send triggering data (starts pending activation)
        high_temp_data = SensorData(
            SensorId="test_sensor",
            Time=datetime.now(timezone.utc),
            Tags={},
            Fields={"temperature": 105.0}
        )

        trigger_result = engine.evaluate_alert(
            integration_alert_rule_with_delays, high_temp_data)
        await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, high_temp_data
        )

        # Wait less than activation delay
        await asyncio.sleep(1)

        # Send normal data (condition cleared)
        normal_temp_data = SensorData(
            SensorId="test_sensor",
            Time=datetime.now(timezone.utc),
            Tags={},
            Fields={"temperature": 90.0}
        )

        trigger_result = engine.evaluate_alert(
            integration_alert_rule_with_delays, normal_temp_data)
        state_change = await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, normal_temp_data
        )

        # Should have returned to inactive
        assert state_change is not None
        assert state_change.new_state == AlertState.INACTIVE
        assert state_change.previous_state == AlertState.PENDING_ACTIVATION

        # Verify pending activation is cleared
        pending = await cache_service.get_pending_activation(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id,
            integration_alert_rule_with_delays.id
        )
        assert pending is None

        # Cleanup
        await cache_service.clear_all_alert_data_for_mission(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id
        )


@pytest.mark.integration
class TestAlertIntegrationAcknowledgment:
    """Integration tests for alert acknowledgment."""

    @pytest.mark.asyncio
    async def test_acknowledge_active_alert(
        self, real_redis_manager, integration_mission_context, integration_alert_rule
    ):
        """Test acknowledging an active alert."""
        cache_service = AlertCacheService(real_redis_manager)
        state_service = AlertStateService(cache_service)
        engine = AlertEngine()

        # Activate alert
        high_temp_data = SensorData(
            SensorId="test_sensor",
            Time=datetime.now(timezone.utc),
            Tags={},
            Fields={"temperature": 105.0}
        )

        trigger_result = engine.evaluate_alert(
            integration_alert_rule, high_temp_data)
        await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, high_temp_data
        )

        # Acknowledge the alert
        ack_time = await cache_service.set_acknowledgment(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_alert_rule.id
        )

        assert ack_time is not None

        # Verify acknowledgment is stored
        stored_ack = await cache_service.get_acknowledgment(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_alert_rule.id
        )

        assert stored_ack is not None
        assert stored_ack == ack_time

        # Cleanup
        await cache_service.clear_acknowledgment(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_alert_rule.id
        )
        await cache_service.clear_all_alert_data_for_mission(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id
        )

    @pytest.mark.asyncio
    async def test_acknowledgment_cleared_on_deactivation(
        self, real_redis_manager, integration_mission_context, integration_alert_rule
    ):
        """Test that acknowledgment is cleared when alert deactivates."""
        cache_service = AlertCacheService(real_redis_manager)
        state_service = AlertStateService(cache_service)
        engine = AlertEngine()

        # Activate alert
        high_temp_data = SensorData(
            SensorId="test_sensor",
            Time=datetime.now(timezone.utc),
            Tags={},
            Fields={"temperature": 105.0}
        )

        trigger_result = engine.evaluate_alert(
            integration_alert_rule, high_temp_data)
        await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, high_temp_data
        )

        # Acknowledge it
        await cache_service.set_acknowledgment(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_alert_rule.id
        )

        # Deactivate
        normal_temp_data = SensorData(
            SensorId="test_sensor",
            Time=datetime.now(timezone.utc),
            Tags={},
            Fields={"temperature": 90.0}
        )

        trigger_result = engine.evaluate_alert(
            integration_alert_rule, normal_temp_data)
        await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, normal_temp_data
        )

        # Verify acknowledgment is cleared
        stored_ack = await cache_service.get_acknowledgment(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_alert_rule.id
        )

        assert stored_ack is None

        # Cleanup
        await cache_service.clear_all_alert_data_for_mission(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id
        )


@pytest.mark.integration
class TestAlertIntegrationEventQueue:
    """Integration tests for alert event queuing."""

    @pytest.mark.asyncio
    async def test_events_queued_on_activation(
        self, real_redis_manager, integration_mission_context, integration_alert_rule
    ):
        """Test that events are queued when alert activates."""
        cache_service = AlertCacheService(real_redis_manager)
        state_service = AlertStateService(cache_service)
        engine = AlertEngine()

        # Get initial queue length
        initial_length = await cache_service.get_queue_length()

        # Activate alert
        high_temp_data = SensorData(
            SensorId="test_sensor",
            Time=datetime.now(timezone.utc),
            Tags={},
            Fields={"temperature": 105.0}
        )

        trigger_result = engine.evaluate_alert(
            integration_alert_rule, high_temp_data)
        await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, high_temp_data
        )

        # Verify event was queued
        new_length = await cache_service.get_queue_length()
        assert new_length > initial_length

        # Dequeue and verify event
        event = await cache_service.dequeue_alert_event()
        assert event is not None
        assert event.event_type == AlertEventType.ACTIVATED

        # Cleanup
        await cache_service.clear_all_alert_data_for_mission(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id
        )

    @pytest.mark.asyncio
    async def test_events_queued_on_deactivation(
        self, real_redis_manager, integration_mission_context, integration_alert_rule
    ):
        """Test that events are queued when alert deactivates."""
        cache_service = AlertCacheService(real_redis_manager)
        state_service = AlertStateService(cache_service)
        engine = AlertEngine()

        # Drain any leftover events from previous tests
        while True:
            event = await cache_service.dequeue_alert_event(timeout=0)
            if event is None:
                break

        # Activate alert
        high_temp_data = SensorData(
            SensorId="test_sensor",
            Time=datetime.now(timezone.utc),
            Tags={},
            Fields={"temperature": 105.0}
        )

        trigger_result = engine.evaluate_alert(
            integration_alert_rule, high_temp_data)
        await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, high_temp_data
        )

        # Clear activation event
        activation_event = await cache_service.dequeue_alert_event()
        assert activation_event is not None
        assert activation_event.event_type == AlertEventType.ACTIVATED

        # Deactivate alert
        normal_temp_data = SensorData(
            SensorId="test_sensor",
            Time=datetime.now(timezone.utc),
            Tags={},
            Fields={"temperature": 90.0}
        )

        trigger_result = engine.evaluate_alert(
            integration_alert_rule, normal_temp_data)
        await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, normal_temp_data
        )

        # Dequeue and verify deactivation event
        event = await cache_service.dequeue_alert_event()
        assert event is not None
        assert event.event_type == AlertEventType.DEACTIVATED

        # Cleanup
        await cache_service.clear_all_alert_data_for_mission(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id
        )


@pytest.mark.integration
class TestAlertIntegrationMultiCriteria:
    """Integration tests for multi-criteria alerts."""

    @pytest.mark.asyncio
    async def test_and_logic_requires_all_criteria(
        self, real_redis_manager, integration_mission_context
    ):
        """Test AND logic requires all criteria to match."""
        cache_service = AlertCacheService(real_redis_manager)
        state_service = AlertStateService(cache_service)
        engine = AlertEngine()

        # Create AND rule
        and_rule = AlertRule(
            id="and_test_alert",
            name="AND Test Alert",
            description="Requires both conditions",
            severity=AlertSeverity.CRITICAL,
            system="Test System",
            message="Both conditions met",
            triggerCriteria=[
                AlertTriggerCriteria(
                    sensorId="test_sensor",
                    fieldId="temperature",
                    tagValues={},
                    rule=AlertRuleOperator.GREATER_THAN,
                    threshold="100"
                ),
                AlertTriggerCriteria(
                    sensorId="test_sensor",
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

        # Only one condition met (should not activate)
        partial_data = SensorData(
            SensorId="test_sensor",
            Time=datetime.now(timezone.utc),
            Tags={},
            Fields={"temperature": 105.0, "pressure": 40.0}
        )

        trigger_result = engine.evaluate_alert(and_rule, partial_data)
        state_change = await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, partial_data
        )

        # Should not activate
        assert state_change is None or state_change.new_state != AlertState.ACTIVE

        # Both conditions met (should activate)
        full_data = SensorData(
            SensorId="test_sensor",
            Time=datetime.now(timezone.utc),
            Tags={},
            Fields={"temperature": 105.0, "pressure": 55.0}
        )

        trigger_result = engine.evaluate_alert(and_rule, full_data)
        state_change = await state_service.process_alert_trigger(
            trigger_result, integration_mission_context, full_data
        )

        # Should activate
        assert state_change is not None
        assert state_change.new_state == AlertState.ACTIVE

        # Cleanup
        await cache_service.clear_all_alert_data_for_mission(
            integration_mission_context.manager_id,
            integration_mission_context.user_id,
            integration_mission_context.mission_id
        )


@pytest.mark.integration
class TestAlertIntegrationMissionIsolation:
    """Integration tests for mission-scoped alert isolation."""

    @pytest.mark.asyncio
    async def test_alerts_are_isolated_by_mission(self, real_redis_manager):
        """Test that alerts from different missions are isolated."""
        cache_service = AlertCacheService(real_redis_manager)
        state_service = AlertStateService(cache_service)
        engine = AlertEngine()

        import uuid

        # Create two different mission contexts
        mission1 = MissionContext(
            manager_id="test_mgr",
            user_id="test_user",
            mission_id=f"mission1_{uuid.uuid4().hex[:8]}"
        )

        mission2 = MissionContext(
            manager_id="test_mgr",
            user_id="test_user",
            mission_id=f"mission2_{uuid.uuid4().hex[:8]}"
        )

        # Create alert rule
        rule = AlertRule(
            id="isolation_test",
            name="Isolation Test",
            description="Test mission isolation",
            severity=AlertSeverity.WARNING,
            system="Test",
            message="Test",
            triggerCriteria=[
                AlertTriggerCriteria(
                    sensorId="test_sensor",
                    fieldId="value",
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

        # Activate alert in mission1
        high_data = SensorData(
            SensorId="test_sensor",
            Time=datetime.now(timezone.utc),
            Tags={},
            Fields={"value": 60}
        )

        trigger_result = engine.evaluate_alert(rule, high_data)
        await state_service.process_alert_trigger(trigger_result, mission1, high_data)

        # Verify alert exists in mission1
        alert1 = await cache_service.get_active_alert(
            mission1.manager_id, mission1.user_id, mission1.mission_id, rule.id
        )
        assert alert1 is not None

        # Verify alert does NOT exist in mission2
        alert2 = await cache_service.get_active_alert(
            mission2.manager_id, mission2.user_id, mission2.mission_id, rule.id
        )
        assert alert2 is None

        # Cleanup
        await cache_service.clear_all_alert_data_for_mission(
            mission1.manager_id, mission1.user_id, mission1.mission_id
        )
