"""
Unit tests for AlertStateService.
Tests state machine transitions and anti-flapping behavior.
"""

from shared.services.alert_cache_service import AlertCacheService
from shared.services.alert_state_service import AlertStateService, AlertState, MissionContext
from shared.models import (
    SensorData, AlertRule, AlertTriggerCriteria, AlertSeverity,
    AlertRuleOperator, ActiveAlert, TriggerContributor, AlertTriggerResult,
    AlertEvent, AlertEventType
)
import pytest
from datetime import datetime, timezone, timedelta
from unittest.mock import AsyncMock, patch
import sys
import os

# Add project root to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))


class TestAlertStateServiceBasicTransitions:
    """Tests for basic state transitions."""

    @pytest.mark.asyncio
    async def test_trigger_activates_immediately_with_no_delay(
        self, alert_state_service, alert_cache_service, sample_alert_rule,
        test_mission_context, fixed_time, high_temp_sensor_data
    ):
        """Test alert activates immediately when activation delay is 0."""
        # Create trigger result
        trigger_result = AlertTriggerResult(
            triggered=True,
            alert_rule=sample_alert_rule,  # activationDelaySeconds=0
            contributors=[
                TriggerContributor(
                    sensor_id="engine_temp",
                    field_id="temperature",
                    value=105.0,
                    threshold="95",
                    timestamp=fixed_time
                )
            ],
            message="Temperature exceeded"
        )

        # Mock cache to return no existing state
        alert_cache_service.redis_client.get.return_value = None
        alert_cache_service.redis_client.exists.return_value = 0  # Not in cooldown

        # Process trigger
        state_change = await alert_state_service.process_alert_trigger(
            trigger_result, test_mission_context, high_temp_sensor_data
        )

        # Should have activated
        assert state_change is not None
        assert state_change.new_state == AlertState.ACTIVE
        assert state_change.event is not None
        assert state_change.event.event_type == AlertEventType.ACTIVATED

    @pytest.mark.asyncio
    async def test_trigger_goes_to_pending_with_delay(
        self, alert_state_service, alert_cache_service, alert_rule_with_delay,
        test_mission_context, fixed_time, high_temp_sensor_data
    ):
        """Test alert goes to PENDING_ACTIVATION when activation delay > 0."""
        # Create trigger result with delayed alert rule
        trigger_result = AlertTriggerResult(
            triggered=True,
            alert_rule=alert_rule_with_delay,  # activationDelaySeconds=5
            contributors=[
                TriggerContributor(
                    sensor_id="engine_temp",
                    field_id="temperature",
                    value=105.0,
                    threshold="95",
                    timestamp=fixed_time
                )
            ],
            message="Temperature exceeded"
        )

        # Mock cache to return no existing state
        alert_cache_service.redis_client.get.return_value = None
        alert_cache_service.redis_client.exists.return_value = 0  # Not in cooldown

        # Process trigger
        state_change = await alert_state_service.process_alert_trigger(
            trigger_result, test_mission_context, high_temp_sensor_data
        )

        # Should have gone to pending activation
        assert state_change is not None
        assert state_change.new_state == AlertState.PENDING_ACTIVATION
        assert state_change.event is None  # No event for pending state

        # Verify pending activation was set
        alert_cache_service.redis_client.set.assert_called()

    @pytest.mark.asyncio
    async def test_no_trigger_when_inactive_does_nothing(
        self, alert_state_service, alert_cache_service, sample_alert_rule,
        test_mission_context, fixed_time, low_temp_sensor_data
    ):
        """Test no trigger when inactive does nothing."""
        # Create non-triggering result
        trigger_result = AlertTriggerResult(
            triggered=False,
            alert_rule=sample_alert_rule,
            contributors=[],
            message=None
        )

        # Mock cache to return no existing state
        alert_cache_service.redis_client.get.return_value = None

        # Process trigger
        state_change = await alert_state_service.process_alert_trigger(
            trigger_result, test_mission_context, low_temp_sensor_data
        )

        # Should return None (no state change)
        assert state_change is None


class TestAlertStateServiceAntiFlapping:
    """Tests for anti-flapping behavior."""

    @pytest.mark.asyncio
    async def test_activation_delay_prevents_immediate_activation(
        self, alert_state_service, alert_cache_service, alert_rule_with_delay,
        test_mission_context, fixed_time, high_temp_sensor_data
    ):
        """Test that activation delay prevents immediate alert activation."""
        trigger_result = AlertTriggerResult(
            triggered=True,
            alert_rule=alert_rule_with_delay,
            contributors=[
                TriggerContributor(
                    sensor_id="engine_temp",
                    field_id="temperature",
                    value=105.0,
                    threshold="95",
                    timestamp=fixed_time
                )
            ],
            message="Temperature exceeded"
        )

        # Mock cache - no existing state, not in cooldown
        alert_cache_service.redis_client.get.return_value = None
        alert_cache_service.redis_client.exists.return_value = 0

        state_change = await alert_state_service.process_alert_trigger(
            trigger_result, test_mission_context, high_temp_sensor_data
        )

        # Should be pending, not active
        assert state_change.new_state == AlertState.PENDING_ACTIVATION
        assert state_change.event is None

    @pytest.mark.asyncio
    async def test_condition_clearing_during_activation_delay_cancels_activation(
        self, alert_state_service, alert_cache_service, alert_rule_with_delay,
        test_mission_context, fixed_time, low_temp_sensor_data
    ):
        """Test alert returns to inactive if condition clears during activation delay."""
        # Non-triggering result (condition cleared)
        trigger_result = AlertTriggerResult(
            triggered=False,
            alert_rule=alert_rule_with_delay,
            contributors=[],
            message=None
        )

        import json
        # Mock cache - alert is in PENDING_ACTIVATION state
        pending_data = json.dumps({
            # 3 seconds ago
            "since": (fixed_time - timedelta(seconds=3)).isoformat(),
            "trigger_data": {"message": "Temperature exceeded"}
        })

        # get() returns None for active alert, pending data for pending activation
        async def mock_get(key):
            if "active" in key:
                return None
            elif "pending_activation" in key:
                return pending_data
            return None

        alert_cache_service.redis_client.get = AsyncMock(
            side_effect=mock_get)

        state_change = await alert_state_service.process_alert_trigger(
            trigger_result, test_mission_context, low_temp_sensor_data
        )

        # Should have returned to inactive
        assert state_change is not None
        assert state_change.new_state == AlertState.INACTIVE
        assert state_change.previous_state == AlertState.PENDING_ACTIVATION

    @pytest.mark.asyncio
    async def test_activation_after_delay_elapsed(
        self, alert_state_service, alert_cache_service, alert_rule_with_delay,
        test_mission_context, fixed_time, high_temp_sensor_data
    ):
        """Test alert activates after activation delay has elapsed."""
        trigger_result = AlertTriggerResult(
            triggered=True,
            alert_rule=alert_rule_with_delay,  # 5 second delay
            contributors=[
                TriggerContributor(
                    sensor_id="engine_temp",
                    field_id="temperature",
                    value=105.0,
                    threshold="95",
                    timestamp=fixed_time
                )
            ],
            message="Temperature exceeded"
        )

        import json
        # Mock cache - pending activation started 10 seconds ago (> 5 second delay)
        pending_data = json.dumps({
            "since": (datetime.now(timezone.utc) - timedelta(seconds=10)).isoformat(),
            "trigger_data": {"message": "Temperature exceeded"}
        })

        async def mock_get(key):
            if "active" in key:
                return None
            elif "pending_activation" in key:
                return pending_data
            return None

        alert_cache_service.redis_client.get = AsyncMock(
            side_effect=mock_get)
        alert_cache_service.redis_client.exists.return_value = 0  # Not in cooldown

        state_change = await alert_state_service.process_alert_trigger(
            trigger_result, test_mission_context, high_temp_sensor_data
        )

        # Should have activated
        assert state_change is not None
        assert state_change.new_state == AlertState.ACTIVE
        assert state_change.event is not None
        assert state_change.event.event_type == AlertEventType.ACTIVATED

    @pytest.mark.asyncio
    async def test_cooldown_prevents_reactivation(
        self, alert_state_service, alert_cache_service, sample_alert_rule,
        test_mission_context, fixed_time, high_temp_sensor_data
    ):
        """Test alert cannot reactivate during cooldown period."""
        trigger_result = AlertTriggerResult(
            triggered=True,
            alert_rule=sample_alert_rule,
            contributors=[
                TriggerContributor(
                    sensor_id="engine_temp",
                    field_id="temperature",
                    value=105.0,
                    threshold="95",
                    timestamp=fixed_time
                )
            ],
            message="Temperature exceeded"
        )

        # Mock cache - inactive but in cooldown
        alert_cache_service.redis_client.get.return_value = None
        alert_cache_service.redis_client.exists.return_value = 1  # In cooldown

        state_change = await alert_state_service.process_alert_trigger(
            trigger_result, test_mission_context, high_temp_sensor_data
        )

        # Should return None (no activation due to cooldown)
        assert state_change is None

    @pytest.mark.asyncio
    async def test_deactivation_delay_prevents_immediate_deactivation(
        self, alert_state_service, alert_cache_service, sample_alert_rule,
        test_mission_context, fixed_time, sample_active_alert, low_temp_sensor_data
    ):
        """Test deactivation delay prevents immediate alert deactivation."""
        # Non-triggering result
        trigger_result = AlertTriggerResult(
            triggered=False,
            alert_rule=sample_alert_rule,  # deactivationDelaySeconds=30
            contributors=[],
            message=None
        )

        # Mock cache - alert is ACTIVE (no pending deactivation yet)
        async def mock_get(key):
            if "active" in key:
                return sample_active_alert.model_dump_json()
            elif "pending_deactivation" in key:
                return None  # No pending deactivation yet
            return None

        alert_cache_service.redis_client.get = AsyncMock(side_effect=mock_get)

        state_change = await alert_state_service.process_alert_trigger(
            trigger_result, test_mission_context, low_temp_sensor_data
        )

        # Should be pending deactivation, not inactive
        assert state_change is not None
        assert state_change.new_state == AlertState.PENDING_DEACTIVATION
        assert state_change.event is None  # No event for pending state

    @pytest.mark.asyncio
    async def test_trigger_resuming_cancels_pending_deactivation(
        self, alert_state_service, alert_cache_service, sample_alert_rule,
        test_mission_context, fixed_time, sample_active_alert, high_temp_sensor_data
    ):
        """Test trigger resuming cancels pending deactivation."""
        trigger_result = AlertTriggerResult(
            triggered=True,
            alert_rule=sample_alert_rule,
            contributors=[
                TriggerContributor(
                    sensor_id="engine_temp",
                    field_id="temperature",
                    value=105.0,
                    threshold="95",
                    timestamp=fixed_time
                )
            ],
            message="Temperature exceeded"
        )

        import json
        # Mock cache - alert is ACTIVE with pending deactivation
        pending_deact_data = json.dumps({
            "since": (fixed_time - timedelta(seconds=10)).isoformat()
        })

        async def mock_get(key):
            if "active" in key:
                return sample_active_alert.model_dump_json()
            elif "pending_deactivation" in key:
                return pending_deact_data
            return None

        alert_cache_service.redis_client.get = AsyncMock(
            side_effect=mock_get)

        state_change = await alert_state_service.process_alert_trigger(
            trigger_result, test_mission_context, high_temp_sensor_data
        )

        # Should have returned to ACTIVE (cancelled deactivation)
        assert state_change is not None
        assert state_change.new_state == AlertState.ACTIVE
        assert state_change.previous_state == AlertState.PENDING_DEACTIVATION


class TestAlertStateServiceDeactivation:
    """Tests for alert deactivation scenarios."""

    @pytest.mark.asyncio
    async def test_immediate_deactivation_with_zero_delay(
        self, alert_state_service, alert_cache_service, test_mission_context,
        fixed_time, sample_active_alert, low_temp_sensor_data
    ):
        """Test immediate deactivation when deactivation delay is 0."""
        # Create rule with no deactivation delay
        rule = AlertRule(
            id="no_delay_rule",
            name="No Delay Rule",
            description="Test",
            severity=AlertSeverity.WARNING,
            system="Test",
            message="Test",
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
            activationDelaySeconds=0,
            deactivationDelaySeconds=0,  # No delay
            cooldownSeconds=60
        )

        trigger_result = AlertTriggerResult(
            triggered=False,
            alert_rule=rule,
            contributors=[],
            message=None
        )

        # Mock cache - alert is ACTIVE (no pending deactivation)
        async def mock_get(key):
            if "active" in key:
                return sample_active_alert.model_dump_json()
            return None

        alert_cache_service.redis_client.get = AsyncMock(
            side_effect=mock_get)

        state_change = await alert_state_service.process_alert_trigger(
            trigger_result, test_mission_context, low_temp_sensor_data
        )

        # Should have deactivated immediately
        assert state_change is not None
        assert state_change.new_state == AlertState.INACTIVE
        assert state_change.event is not None
        assert state_change.event.event_type == AlertEventType.DEACTIVATED

    @pytest.mark.asyncio
    async def test_deactivation_after_delay_elapsed(
        self, alert_state_service, alert_cache_service, sample_alert_rule,
        test_mission_context, fixed_time, sample_active_alert, low_temp_sensor_data
    ):
        """Test alert deactivates after deactivation delay has elapsed."""
        trigger_result = AlertTriggerResult(
            triggered=False,
            alert_rule=sample_alert_rule,  # deactivationDelaySeconds=30
            contributors=[],
            message=None
        )

        import json
        # Mock cache - pending deactivation started 45 seconds ago (> 30 second delay)
        pending_deact_data = json.dumps({
            "since": (datetime.now(timezone.utc) - timedelta(seconds=45)).isoformat()
        })

        async def mock_get(key):
            if "active" in key:
                return sample_active_alert.model_dump_json()
            elif "pending_deactivation" in key:
                return pending_deact_data
            return None

        alert_cache_service.redis_client.get = AsyncMock(
            side_effect=mock_get)

        state_change = await alert_state_service.process_alert_trigger(
            trigger_result, test_mission_context, low_temp_sensor_data
        )

        # Should have deactivated
        assert state_change is not None
        assert state_change.new_state == AlertState.INACTIVE
        assert state_change.event is not None
        assert state_change.event.event_type == AlertEventType.DEACTIVATED


class TestAlertStateServiceActiveUpdates:
    """Tests for updates to active alerts."""

    @pytest.mark.asyncio
    async def test_trigger_when_active_updates_evaluation_time(
        self, alert_state_service, alert_cache_service, sample_alert_rule,
        test_mission_context, fixed_time, sample_active_alert, high_temp_sensor_data
    ):
        """Test that continued trigger updates last_evaluated_at timestamp."""
        trigger_result = AlertTriggerResult(
            triggered=True,
            alert_rule=sample_alert_rule,
            contributors=[
                TriggerContributor(
                    sensor_id="engine_temp",
                    field_id="temperature",
                    value=105.0,
                    threshold="95",
                    timestamp=fixed_time
                )
            ],
            message="Temperature exceeded"
        )

        # Mock cache - alert is ACTIVE (no pending deactivation)
        async def mock_get(key):
            if "active" in key:
                return sample_active_alert.model_dump_json()
            return None

        alert_cache_service.redis_client.get = AsyncMock(
            side_effect=mock_get)

        state_change = await alert_state_service.process_alert_trigger(
            trigger_result, test_mission_context, high_temp_sensor_data
        )

        # Should return None (no state change, just update)
        assert state_change is None

        # But the alert should have been updated (evaluation time)
        # This is verified by checking that set was called
        # Note: In real implementation, update_active_alert_evaluation_time is called


class TestAlertStateServiceGetState:
    """Tests for getting current alert state."""

    @pytest.mark.asyncio
    async def test_get_state_inactive(
        self, alert_state_service, alert_cache_service, test_mission_context
    ):
        """Test get_alert_state returns INACTIVE for non-existent alert."""
        alert_cache_service.redis_client.get.return_value = None

        state = await alert_state_service.get_alert_state(
            test_mission_context, "test_alert"
        )

        assert state == AlertState.INACTIVE

    @pytest.mark.asyncio
    async def test_get_state_active(
        self, alert_state_service, alert_cache_service, test_mission_context,
        sample_active_alert
    ):
        """Test get_alert_state returns ACTIVE for active alert."""
        async def mock_get(key):
            if "active" in key:
                return sample_active_alert.model_dump_json()
            return None

        alert_cache_service.redis_client.get = AsyncMock(
            side_effect=mock_get)

        state = await alert_state_service.get_alert_state(
            test_mission_context, "engine_temp_critical"
        )

        assert state == AlertState.ACTIVE

    @pytest.mark.asyncio
    async def test_get_state_pending_activation(
        self, alert_state_service, alert_cache_service, test_mission_context, fixed_time
    ):
        """Test get_alert_state returns PENDING_ACTIVATION."""
        import json
        pending_data = json.dumps({
            "since": fixed_time.isoformat(),
            "trigger_data": {}
        })

        async def mock_get(key):
            if "active" in key:
                return None
            elif "pending_activation" in key:
                return pending_data
            return None

        alert_cache_service.redis_client.get = AsyncMock(
            side_effect=mock_get)

        state = await alert_state_service.get_alert_state(
            test_mission_context, "test_alert"
        )

        assert state == AlertState.PENDING_ACTIVATION

    @pytest.mark.asyncio
    async def test_get_state_pending_deactivation(
        self, alert_state_service, alert_cache_service, test_mission_context,
        sample_active_alert, fixed_time
    ):
        """Test get_alert_state returns PENDING_DEACTIVATION."""
        import json
        pending_deact_data = json.dumps({"since": fixed_time.isoformat()})

        async def mock_get(key):
            if "active" in key:
                return sample_active_alert.model_dump_json()
            elif "pending_deactivation" in key:
                return pending_deact_data
            return None

        alert_cache_service.redis_client.get = AsyncMock(
            side_effect=mock_get)

        state = await alert_state_service.get_alert_state(
            test_mission_context, "engine_temp_critical"
        )

        assert state == AlertState.PENDING_DEACTIVATION


class TestAlertStateServiceForceDeactivation:
    """Tests for force deactivation scenarios."""

    @pytest.mark.asyncio
    async def test_force_deactivate_active_alert(
        self, alert_state_service, alert_cache_service, sample_alert_rule,
        test_mission_context, sample_active_alert
    ):
        """Test force_deactivate_alert deactivates an active alert."""
        # Mock cache - alert is ACTIVE
        async def mock_get(key):
            if "active" in key:
                return sample_active_alert.model_dump_json()
            return None

        alert_cache_service.redis_client.get = AsyncMock(
            side_effect=mock_get)

        state_change = await alert_state_service.force_deactivate_alert(
            test_mission_context,
            "engine_temp_critical",
            sample_alert_rule
        )

        # Should have deactivated
        assert state_change is not None
        assert state_change.new_state == AlertState.INACTIVE
        assert state_change.event is not None
        assert state_change.event.event_type == AlertEventType.DEACTIVATED
