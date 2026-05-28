"""
Unit tests for AlertCacheService.
Tests Redis operations for alert state management.
"""

import pytest
import json
from datetime import datetime, timezone, timedelta
from unittest.mock import AsyncMock, MagicMock
import sys
import os

# Add project root to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))

from shared.models import (
    ActiveAlert, AlertEvent, AlertEventType, AlertSeverity,
    TriggerContributor, SensorData
)
from shared.services.alert_cache_service import AlertCacheService


class TestAlertCacheServiceActiveAlerts:
    """Tests for active alert operations."""
    
    @pytest.mark.asyncio
    async def test_set_active_alert(
        self, alert_cache_service, sample_active_alert
    ):
        """Test storing an active alert."""
        await alert_cache_service.set_active_alert(sample_active_alert)
        
        # Verify set was called with correct key pattern
        alert_cache_service.redis_client.set.assert_called_once()
        call_args = alert_cache_service.redis_client.set.call_args
        key = call_args[0][0]
        
        assert "alert:active" in key
        assert sample_active_alert.manager_id in key
        assert sample_active_alert.user_id in key
        assert sample_active_alert.mission_id in key
        assert sample_active_alert.alert_id in key
    
    @pytest.mark.asyncio
    async def test_get_active_alert_exists(
        self, alert_cache_service, sample_active_alert, test_mission_context
    ):
        """Test retrieving an existing active alert."""
        # Mock Redis to return alert JSON
        alert_cache_service.redis_client.get.return_value = sample_active_alert.model_dump_json()
        
        result = await alert_cache_service.get_active_alert(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id,
            sample_active_alert.alert_id
        )
        
        assert result is not None
        assert result.alert_id == sample_active_alert.alert_id
        assert result.severity == sample_active_alert.severity
    
    @pytest.mark.asyncio
    async def test_get_active_alert_not_found(
        self, alert_cache_service, test_mission_context
    ):
        """Test retrieving a non-existent active alert."""
        alert_cache_service.redis_client.get.return_value = None
        
        result = await alert_cache_service.get_active_alert(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id,
            "nonexistent_alert"
        )
        
        assert result is None
    
    @pytest.mark.asyncio
    async def test_remove_active_alert(
        self, alert_cache_service, test_mission_context
    ):
        """Test removing an active alert."""
        alert_cache_service.redis_client.delete.return_value = 1
        
        result = await alert_cache_service.remove_active_alert(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id,
            "test_alert"
        )
        
        assert result is True
        alert_cache_service.redis_client.delete.assert_called_once()
    
    @pytest.mark.asyncio
    async def test_remove_active_alert_not_found(
        self, alert_cache_service, test_mission_context
    ):
        """Test removing a non-existent alert."""
        alert_cache_service.redis_client.delete.return_value = 0
        
        result = await alert_cache_service.remove_active_alert(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id,
            "nonexistent_alert"
        )
        
        assert result is False
    
    @pytest.mark.asyncio
    async def test_get_all_active_alerts(
        self, alert_cache_service, sample_active_alert, test_mission_context
    ):
        """Test retrieving all active alerts for a user."""
        # Create a second alert
        second_alert = ActiveAlert(
            alert_id="second_alert",
            name="Second Alert",
            severity=AlertSeverity.WARNING,
            system="Test System",
            message="Test message",
            triggered_at=datetime.now(timezone.utc),
            last_evaluated_at=datetime.now(timezone.utc),
            trigger_contributors=[],
            logical_operator="OR",
            manager_id=test_mission_context.manager_id,
            user_id=test_mission_context.user_id,
            mission_id=test_mission_context.mission_id
        )
        
        # Mock keys() to return two alert keys
        alert_cache_service.redis_client.keys.return_value = [
            f"alert:active:{test_mission_context.manager_id}:{test_mission_context.user_id}:{test_mission_context.mission_id}:alert1",
            f"alert:active:{test_mission_context.manager_id}:{test_mission_context.user_id}:{test_mission_context.mission_id}:alert2"
        ]
        
        # Mock get() to return different alerts for each key
        alert_jsons = [sample_active_alert.model_dump_json(), second_alert.model_dump_json()]
        alert_cache_service.redis_client.get = AsyncMock(side_effect=alert_jsons)
        
        result = await alert_cache_service.get_all_active_alerts(
            test_mission_context.manager_id,
            test_mission_context.user_id
        )
        
        assert len(result) == 2
    
    @pytest.mark.asyncio
    async def test_get_active_alerts_for_mission(
        self, alert_cache_service, sample_active_alert, test_mission_context
    ):
        """Test retrieving active alerts for a specific mission."""
        alert_cache_service.redis_client.keys.return_value = [
            f"alert:active:{test_mission_context.manager_id}:{test_mission_context.user_id}:{test_mission_context.mission_id}:alert1"
        ]
        alert_cache_service.redis_client.get.return_value = sample_active_alert.model_dump_json()
        
        result = await alert_cache_service.get_active_alerts_for_mission(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id
        )
        
        assert len(result) == 1
        assert result[0].alert_id == sample_active_alert.alert_id


class TestAlertCacheServicePendingActivation:
    """Tests for pending activation operations."""
    
    @pytest.mark.asyncio
    async def test_set_pending_activation(
        self, alert_cache_service, test_mission_context, fixed_time
    ):
        """Test setting pending activation state."""
        trigger_data = {"message": "Test trigger"}
        
        await alert_cache_service.set_pending_activation(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id,
            "test_alert",
            fixed_time,
            trigger_data
        )
        
        # Verify set was called with correct data
        alert_cache_service.redis_client.set.assert_called_once()
        call_args = alert_cache_service.redis_client.set.call_args
        key = call_args[0][0]
        data = json.loads(call_args[0][1])
        
        assert "pending_activation" in key
        assert "since" in data
        assert "trigger_data" in data
    
    @pytest.mark.asyncio
    async def test_get_pending_activation(
        self, alert_cache_service, test_mission_context, fixed_time
    ):
        """Test getting pending activation state."""
        pending_data = {
            "since": fixed_time.isoformat(),
            "trigger_data": {"message": "Test"}
        }
        alert_cache_service.redis_client.get.return_value = json.dumps(pending_data)
        
        result = await alert_cache_service.get_pending_activation(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id,
            "test_alert"
        )
        
        assert result is not None
        assert "since" in result
        assert "trigger_data" in result
    
    @pytest.mark.asyncio
    async def test_get_pending_activation_not_found(
        self, alert_cache_service, test_mission_context
    ):
        """Test getting non-existent pending activation."""
        alert_cache_service.redis_client.get.return_value = None
        
        result = await alert_cache_service.get_pending_activation(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id,
            "test_alert"
        )
        
        assert result is None
    
    @pytest.mark.asyncio
    async def test_clear_pending_activation(
        self, alert_cache_service, test_mission_context
    ):
        """Test clearing pending activation state."""
        alert_cache_service.redis_client.delete.return_value = 1
        
        result = await alert_cache_service.clear_pending_activation(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id,
            "test_alert"
        )
        
        assert result is True


class TestAlertCacheServicePendingDeactivation:
    """Tests for pending deactivation operations."""
    
    @pytest.mark.asyncio
    async def test_set_pending_deactivation(
        self, alert_cache_service, test_mission_context, fixed_time
    ):
        """Test setting pending deactivation state."""
        await alert_cache_service.set_pending_deactivation(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id,
            "test_alert",
            fixed_time
        )
        
        # Verify set was called with correct data
        alert_cache_service.redis_client.set.assert_called_once()
        call_args = alert_cache_service.redis_client.set.call_args
        key = call_args[0][0]
        data = json.loads(call_args[0][1])
        
        assert "pending_deactivation" in key
        assert "since" in data
    
    @pytest.mark.asyncio
    async def test_get_pending_deactivation(
        self, alert_cache_service, test_mission_context, fixed_time
    ):
        """Test getting pending deactivation state."""
        pending_data = {"since": fixed_time.isoformat()}
        alert_cache_service.redis_client.get.return_value = json.dumps(pending_data)
        
        result = await alert_cache_service.get_pending_deactivation(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id,
            "test_alert"
        )
        
        assert result is not None
        assert "since" in result
    
    @pytest.mark.asyncio
    async def test_clear_pending_deactivation(
        self, alert_cache_service, test_mission_context
    ):
        """Test clearing pending deactivation state."""
        alert_cache_service.redis_client.delete.return_value = 1
        
        result = await alert_cache_service.clear_pending_deactivation(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id,
            "test_alert"
        )
        
        assert result is True


class TestAlertCacheServiceCooldown:
    """Tests for cooldown operations."""
    
    @pytest.mark.asyncio
    async def test_set_cooldown(
        self, alert_cache_service, test_mission_context
    ):
        """Test setting cooldown period."""
        ttl_seconds = 60
        
        await alert_cache_service.set_cooldown(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id,
            "test_alert",
            ttl_seconds
        )
        
        # Verify setex was called with correct TTL
        alert_cache_service.redis_client.setex.assert_called_once()
        call_args = alert_cache_service.redis_client.setex.call_args
        key = call_args[0][0]
        ttl = call_args[0][1]
        
        assert "cooldown" in key
        assert ttl == ttl_seconds
    
    @pytest.mark.asyncio
    async def test_is_in_cooldown_true(
        self, alert_cache_service, test_mission_context
    ):
        """Test checking if alert is in cooldown - returns True."""
        alert_cache_service.redis_client.exists.return_value = 1
        
        result = await alert_cache_service.is_in_cooldown(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id,
            "test_alert"
        )
        
        assert result is True
    
    @pytest.mark.asyncio
    async def test_is_in_cooldown_false(
        self, alert_cache_service, test_mission_context
    ):
        """Test checking if alert is in cooldown - returns False."""
        alert_cache_service.redis_client.exists.return_value = 0
        
        result = await alert_cache_service.is_in_cooldown(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id,
            "test_alert"
        )
        
        assert result is False
    
    @pytest.mark.asyncio
    async def test_get_cooldown_ttl(
        self, alert_cache_service, test_mission_context
    ):
        """Test getting remaining cooldown TTL."""
        alert_cache_service.redis_client.ttl.return_value = 45
        
        result = await alert_cache_service.get_cooldown_ttl(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id,
            "test_alert"
        )
        
        assert result == 45


class TestAlertCacheServiceAcknowledgment:
    """Tests for acknowledgment operations."""
    
    @pytest.mark.asyncio
    async def test_set_acknowledgment(
        self, alert_cache_service, test_mission_context
    ):
        """Test setting alert acknowledgment."""
        ack_time = await alert_cache_service.set_acknowledgment(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            "test_alert"
        )
        
        assert ack_time is not None
        alert_cache_service.redis_client.set.assert_called_once()
        
        # Verify key doesn't include mission_id (acks are not mission-scoped)
        call_args = alert_cache_service.redis_client.set.call_args
        key = call_args[0][0]
        assert "alert:ack" in key
        assert test_mission_context.manager_id in key
        assert test_mission_context.user_id in key
    
    @pytest.mark.asyncio
    async def test_get_acknowledgment(
        self, alert_cache_service, test_mission_context, fixed_time
    ):
        """Test getting alert acknowledgment."""
        alert_cache_service.redis_client.get.return_value = fixed_time.isoformat()
        
        result = await alert_cache_service.get_acknowledgment(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            "test_alert"
        )
        
        assert result is not None
        assert result == fixed_time
    
    @pytest.mark.asyncio
    async def test_get_acknowledgment_not_found(
        self, alert_cache_service, test_mission_context
    ):
        """Test getting non-existent acknowledgment."""
        alert_cache_service.redis_client.get.return_value = None
        
        result = await alert_cache_service.get_acknowledgment(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            "test_alert"
        )
        
        assert result is None
    
    @pytest.mark.asyncio
    async def test_clear_acknowledgment(
        self, alert_cache_service, test_mission_context
    ):
        """Test clearing alert acknowledgment."""
        alert_cache_service.redis_client.delete.return_value = 1
        
        result = await alert_cache_service.clear_acknowledgment(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            "test_alert"
        )
        
        assert result is True


class TestAlertCacheServiceEvents:
    """Tests for event publishing and queuing."""
    
    @pytest.mark.asyncio
    async def test_publish_alert_event(
        self, alert_cache_service, sample_alert_event
    ):
        """Test publishing alert event to Pub/Sub."""
        alert_cache_service.redis_client.publish.return_value = 2  # 2 subscribers
        
        subscribers = await alert_cache_service.publish_alert_event(sample_alert_event)
        
        assert subscribers == 2
        alert_cache_service.redis_client.publish.assert_called_once()
        
        # Verify channel name
        call_args = alert_cache_service.redis_client.publish.call_args
        channel = call_args[0][0]
        assert channel == "alert_events"
    
    @pytest.mark.asyncio
    async def test_queue_alert_event(
        self, alert_cache_service, sample_alert_event
    ):
        """Test queuing alert event for InfluxDB."""
        await alert_cache_service.queue_alert_event(sample_alert_event)
        
        alert_cache_service.redis_client.rpush.assert_called_once()
        
        # Verify queue name
        call_args = alert_cache_service.redis_client.rpush.call_args
        queue_name = call_args[0][0]
        assert queue_name == "alert_events_queue"
    
    @pytest.mark.asyncio
    async def test_dequeue_alert_event_non_blocking(
        self, alert_cache_service, sample_alert_event
    ):
        """Test non-blocking dequeue of alert event."""
        alert_cache_service.redis_client.lpop.return_value = sample_alert_event.model_dump_json()
        
        result = await alert_cache_service.dequeue_alert_event(timeout=0)
        
        assert result is not None
        assert result.event_type == AlertEventType.ACTIVATED
        alert_cache_service.redis_client.lpop.assert_called_once()
    
    @pytest.mark.asyncio
    async def test_dequeue_alert_event_blocking(
        self, alert_cache_service, sample_alert_event
    ):
        """Test blocking dequeue of alert event."""
        alert_cache_service.redis_client.blpop.return_value = (
            "alert_events_queue",
            sample_alert_event.model_dump_json()
        )
        
        result = await alert_cache_service.dequeue_alert_event(timeout=5)
        
        assert result is not None
        assert result.event_type == AlertEventType.ACTIVATED
        alert_cache_service.redis_client.blpop.assert_called_once()
    
    @pytest.mark.asyncio
    async def test_dequeue_alert_event_empty(
        self, alert_cache_service
    ):
        """Test dequeue when queue is empty."""
        alert_cache_service.redis_client.lpop.return_value = None
        
        result = await alert_cache_service.dequeue_alert_event(timeout=0)
        
        assert result is None
    
    @pytest.mark.asyncio
    async def test_get_queue_length(
        self, alert_cache_service
    ):
        """Test getting queue length."""
        alert_cache_service.redis_client.llen.return_value = 5
        
        result = await alert_cache_service.get_queue_length()
        
        assert result == 5


class TestAlertCacheServiceCleanup:
    """Tests for cleanup operations."""
    
    @pytest.mark.asyncio
    async def test_clear_all_alert_data_for_mission(
        self, alert_cache_service, test_mission_context
    ):
        """Test clearing all alert data for a mission."""
        # Mock keys() to return multiple keys for different patterns
        alert_cache_service.redis_client.keys = AsyncMock(side_effect=[
            ["alert:active:mgr:user:mission:alert1"],  # active
            ["alert:pending_activation:mgr:user:mission:alert1"],  # pending activation
            [],  # pending deactivation
            ["alert:cooldown:mgr:user:mission:alert1"]  # cooldown
        ])
        alert_cache_service.redis_client.delete.return_value = 1
        
        result = await alert_cache_service.clear_all_alert_data_for_mission(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id
        )
        
        # Should have deleted 3 keys (active, pending_activation, cooldown)
        assert result == 3
    
    @pytest.mark.asyncio
    async def test_get_alert_state_summary(
        self, alert_cache_service, test_mission_context, sample_active_alert, fixed_time
    ):
        """Test getting alert state summary."""
        # Mock various state checks
        async def mock_get(key):
            if "active" in key:
                return sample_active_alert.model_dump_json()
            elif "pending_activation" in key:
                return None
            elif "pending_deactivation" in key:
                return None
            elif "ack" in key:
                return fixed_time.isoformat()
            return None
        
        alert_cache_service.redis_client.get = AsyncMock(side_effect=mock_get)
        alert_cache_service.redis_client.exists.return_value = 0  # Not in cooldown
        alert_cache_service.redis_client.ttl.return_value = -2  # No TTL
        
        result = await alert_cache_service.get_alert_state_summary(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id,
            "engine_temp_critical"
        )
        
        assert result["is_active"] is True
        assert result["in_cooldown"] is False
        assert result["acknowledged"] is True


class TestAlertCacheServiceKeyBuilding:
    """Tests for Redis key building."""
    
    def test_build_scope_key(self, alert_cache_service):
        """Test building a scoped Redis key."""
        key = alert_cache_service._build_scope_key(
            "alert:active",
            "manager1",
            "user1",
            "mission1",
            "alert1"
        )
        
        assert key == "alert:active:manager1:user1:mission1:alert1"
    
    def test_build_ack_key(self, alert_cache_service):
        """Test building an acknowledgment key (no mission scope)."""
        key = alert_cache_service._build_ack_key(
            "manager1",
            "user1",
            "alert1"
        )
        
        assert key == "alert:ack:manager1:user1:alert1"
        assert "mission" not in key


class TestAlertCacheServiceEvaluationTimeUpdate:
    """Tests for updating alert evaluation time."""
    
    @pytest.mark.asyncio
    async def test_update_active_alert_evaluation_time(
        self, alert_cache_service, sample_active_alert, test_mission_context
    ):
        """Test updating the last_evaluated_at timestamp."""
        # Mock getting the existing alert
        alert_cache_service.redis_client.get.return_value = sample_active_alert.model_dump_json()
        
        new_time = datetime.now(timezone.utc)
        
        result = await alert_cache_service.update_active_alert_evaluation_time(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id,
            sample_active_alert.alert_id,
            new_time
        )
        
        assert result is True
        # set should be called to update the alert
        assert alert_cache_service.redis_client.set.called
    
    @pytest.mark.asyncio
    async def test_update_active_alert_evaluation_time_not_found(
        self, alert_cache_service, test_mission_context
    ):
        """Test updating evaluation time for non-existent alert."""
        alert_cache_service.redis_client.get.return_value = None
        
        result = await alert_cache_service.update_active_alert_evaluation_time(
            test_mission_context.manager_id,
            test_mission_context.user_id,
            test_mission_context.mission_id,
            "nonexistent",
            datetime.now(timezone.utc)
        )
        
        assert result is False
