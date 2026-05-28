"""
Alert cache service for managing alert state in Redis.
Handles all alert-related Redis operations including active alerts,
pending states, cooldowns, acknowledgments, and event publishing.
"""

import json
import logging
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone

from ..models import (
    ActiveAlert,
    AlertEvent,
    AlertEventType,
    TriggerContributor,
)
from ..core.redis_manager import RedisManager


logger = logging.getLogger(__name__)


def utc_now() -> datetime:
    """Get current UTC datetime with timezone info"""
    return datetime.now(timezone.utc)


class AlertCacheService:
    """
    Service for managing alert state operations in Redis.
    Provides high-level interface for alert data management.
    
    Redis Key Structure:
    - alert:active:{mgr}:{user}:{mission}:{alert_id} - Active alert state
    - alert:pending_activation:{mgr}:{user}:{mission}:{alert_id} - Waiting to activate
    - alert:pending_deactivation:{mgr}:{user}:{mission}:{alert_id} - Waiting to deactivate
    - alert:cooldown:{mgr}:{user}:{mission}:{alert_id} - Re-activation cooldown
    - alert:ack:{mgr}:{user}:{alert_id} - User acknowledgment
    - alert_events_queue - Queue for Influx Publisher
    """
    
    # Key prefixes
    PREFIX_ACTIVE = "alert:active"
    PREFIX_PENDING_ACTIVATION = "alert:pending_activation"
    PREFIX_PENDING_DEACTIVATION = "alert:pending_deactivation"
    PREFIX_COOLDOWN = "alert:cooldown"
    PREFIX_ACK = "alert:ack"
    QUEUE_ALERT_EVENTS = "alert_events_queue"
    PUBSUB_CHANNEL = "alert_events"
    
    def __init__(self, redis_manager: RedisManager):
        """
        Initialize AlertCacheService.
        
        Args:
            redis_manager: RedisManager instance for Redis operations
        """
        self.redis_manager = redis_manager
        self.redis_client = redis_manager.redis_client
    
    def _build_scope_key(self, prefix: str, manager_id: str, user_id: str, 
                         mission_id: str, alert_id: str) -> str:
        """Build a fully scoped Redis key."""
        return f"{prefix}:{manager_id}:{user_id}:{mission_id}:{alert_id}"
    
    def _build_ack_key(self, manager_id: str, user_id: str, alert_id: str) -> str:
        """Build acknowledgment key (not mission-scoped for persistence)."""
        return f"{self.PREFIX_ACK}:{manager_id}:{user_id}:{alert_id}"
    
    # =========================================================================
    # Active Alert Operations
    # =========================================================================
    
    async def set_active_alert(self, alert: ActiveAlert) -> None:
        """
        Store an active alert in Redis.
        
        Args:
            alert: The ActiveAlert to store
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        key = self._build_scope_key(
            self.PREFIX_ACTIVE,
            alert.manager_id,
            alert.user_id,
            alert.mission_id,
            alert.alert_id
        )
        
        try:
            await self.redis_client.set(key, alert.model_dump_json())
            logger.info(f"✓ Set active alert: {key}")
        except Exception as e:
            logger.error(f"✗ Failed to set active alert: {e}")
            raise
    
    async def get_active_alert(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str,
        alert_id: str
    ) -> Optional[ActiveAlert]:
        """
        Get an active alert by its scoped identifiers.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID
            alert_id: Alert ID
            
        Returns:
            ActiveAlert if found, None otherwise
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        key = self._build_scope_key(
            self.PREFIX_ACTIVE,
            manager_id,
            user_id,
            mission_id,
            alert_id
        )
        
        result_json = await self.redis_client.get(key)
        
        if result_json:
            try:
                return ActiveAlert.model_validate_json(result_json)
            except Exception as e:
                logger.error(f"Failed to parse active alert: {e}")
        
        return None
    
    async def remove_active_alert(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str,
        alert_id: str
    ) -> bool:
        """
        Remove an active alert from Redis.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID
            alert_id: Alert ID
            
        Returns:
            True if deleted, False if not found
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        key = self._build_scope_key(
            self.PREFIX_ACTIVE,
            manager_id,
            user_id,
            mission_id,
            alert_id
        )
        
        deleted = await self.redis_client.delete(key)
        
        if deleted:
            logger.info(f"✓ Removed active alert: {key}")
        
        return bool(deleted)
    
    async def get_all_active_alerts(
        self,
        manager_id: str,
        user_id: str
    ) -> List[ActiveAlert]:
        """
        Get all active alerts for a manager/user combination.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            
        Returns:
            List of ActiveAlert objects
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        # Pattern to match all alerts for this manager/user across all missions
        pattern = f"{self.PREFIX_ACTIVE}:{manager_id}:{user_id}:*"
        keys = await self.redis_client.keys(pattern)
        
        alerts = []
        for key in keys:
            result_json = await self.redis_client.get(key)
            if result_json:
                try:
                    alert = ActiveAlert.model_validate_json(result_json)
                    alerts.append(alert)
                except Exception as e:
                    logger.error(f"Failed to parse active alert for key {key}: {e}")
        
        return alerts
    
    async def get_active_alerts_for_mission(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str
    ) -> List[ActiveAlert]:
        """
        Get all active alerts for a specific mission.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID
            
        Returns:
            List of ActiveAlert objects for the mission
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        pattern = f"{self.PREFIX_ACTIVE}:{manager_id}:{user_id}:{mission_id}:*"
        keys = await self.redis_client.keys(pattern)
        
        alerts = []
        for key in keys:
            result_json = await self.redis_client.get(key)
            if result_json:
                try:
                    alert = ActiveAlert.model_validate_json(result_json)
                    alerts.append(alert)
                except Exception as e:
                    logger.error(f"Failed to parse active alert for key {key}: {e}")
        
        return alerts
    
    async def update_active_alert_evaluation_time(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str,
        alert_id: str,
        evaluation_time: datetime = None
    ) -> bool:
        """
        Update the last_evaluated_at timestamp for an active alert.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID
            alert_id: Alert ID
            evaluation_time: Time of evaluation (defaults to now)
            
        Returns:
            True if updated, False if alert not found
        """
        alert = await self.get_active_alert(manager_id, user_id, mission_id, alert_id)
        
        if not alert:
            return False
        
        alert.last_evaluated_at = evaluation_time or utc_now()
        await self.set_active_alert(alert)
        return True
    
    # =========================================================================
    # Pending Activation Operations
    # =========================================================================
    
    async def set_pending_activation(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str,
        alert_id: str,
        since: datetime,
        trigger_data: Dict[str, Any]
    ) -> None:
        """
        Set pending activation state for an alert.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID
            alert_id: Alert ID
            since: When the trigger condition started
            trigger_data: Data about what triggered the alert
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        key = self._build_scope_key(
            self.PREFIX_PENDING_ACTIVATION,
            manager_id,
            user_id,
            mission_id,
            alert_id
        )
        
        data = {
            "since": since.isoformat(),
            "trigger_data": trigger_data
        }
        
        try:
            await self.redis_client.set(key, json.dumps(data))
            logger.debug(f"Set pending activation: {key}")
        except Exception as e:
            logger.error(f"Failed to set pending activation: {e}")
            raise
    
    async def get_pending_activation(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str,
        alert_id: str
    ) -> Optional[Dict[str, Any]]:
        """
        Get pending activation data for an alert.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID
            alert_id: Alert ID
            
        Returns:
            Dictionary with 'since' and 'trigger_data' if pending, None otherwise
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        key = self._build_scope_key(
            self.PREFIX_PENDING_ACTIVATION,
            manager_id,
            user_id,
            mission_id,
            alert_id
        )
        
        result = await self.redis_client.get(key)
        
        if result:
            try:
                return json.loads(result)
            except Exception as e:
                logger.error(f"Failed to parse pending activation data: {e}")
        
        return None
    
    async def clear_pending_activation(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str,
        alert_id: str
    ) -> bool:
        """
        Clear pending activation state for an alert.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID
            alert_id: Alert ID
            
        Returns:
            True if cleared, False if not found
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        key = self._build_scope_key(
            self.PREFIX_PENDING_ACTIVATION,
            manager_id,
            user_id,
            mission_id,
            alert_id
        )
        
        deleted = await self.redis_client.delete(key)
        
        if deleted:
            logger.debug(f"Cleared pending activation: {key}")
        
        return bool(deleted)
    
    # =========================================================================
    # Pending Deactivation Operations
    # =========================================================================
    
    async def set_pending_deactivation(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str,
        alert_id: str,
        since: datetime
    ) -> None:
        """
        Set pending deactivation state for an alert.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID
            alert_id: Alert ID
            since: When the condition cleared
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        key = self._build_scope_key(
            self.PREFIX_PENDING_DEACTIVATION,
            manager_id,
            user_id,
            mission_id,
            alert_id
        )
        
        data = {"since": since.isoformat()}
        
        try:
            await self.redis_client.set(key, json.dumps(data))
            logger.debug(f"Set pending deactivation: {key}")
        except Exception as e:
            logger.error(f"Failed to set pending deactivation: {e}")
            raise
    
    async def get_pending_deactivation(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str,
        alert_id: str
    ) -> Optional[Dict[str, Any]]:
        """
        Get pending deactivation data for an alert.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID
            alert_id: Alert ID
            
        Returns:
            Dictionary with 'since' if pending deactivation, None otherwise
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        key = self._build_scope_key(
            self.PREFIX_PENDING_DEACTIVATION,
            manager_id,
            user_id,
            mission_id,
            alert_id
        )
        
        result = await self.redis_client.get(key)
        
        if result:
            try:
                return json.loads(result)
            except Exception as e:
                logger.error(f"Failed to parse pending deactivation data: {e}")
        
        return None
    
    async def clear_pending_deactivation(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str,
        alert_id: str
    ) -> bool:
        """
        Clear pending deactivation state for an alert.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID
            alert_id: Alert ID
            
        Returns:
            True if cleared, False if not found
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        key = self._build_scope_key(
            self.PREFIX_PENDING_DEACTIVATION,
            manager_id,
            user_id,
            mission_id,
            alert_id
        )
        
        deleted = await self.redis_client.delete(key)
        
        if deleted:
            logger.debug(f"Cleared pending deactivation: {key}")
        
        return bool(deleted)
    
    # =========================================================================
    # Cooldown Operations
    # =========================================================================
    
    async def set_cooldown(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str,
        alert_id: str,
        ttl_seconds: int
    ) -> None:
        """
        Set cooldown period for an alert using Redis TTL.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID
            alert_id: Alert ID
            ttl_seconds: Cooldown duration in seconds
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        key = self._build_scope_key(
            self.PREFIX_COOLDOWN,
            manager_id,
            user_id,
            mission_id,
            alert_id
        )
        
        try:
            # Use SETEX for automatic expiration
            await self.redis_client.setex(key, ttl_seconds, "1")
            logger.debug(f"Set cooldown for {ttl_seconds}s: {key}")
        except Exception as e:
            logger.error(f"Failed to set cooldown: {e}")
            raise
    
    async def is_in_cooldown(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str,
        alert_id: str
    ) -> bool:
        """
        Check if an alert is in cooldown period.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID
            alert_id: Alert ID
            
        Returns:
            True if in cooldown, False otherwise
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        key = self._build_scope_key(
            self.PREFIX_COOLDOWN,
            manager_id,
            user_id,
            mission_id,
            alert_id
        )
        
        result = await self.redis_client.exists(key)
        return bool(result)
    
    async def get_cooldown_ttl(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str,
        alert_id: str
    ) -> int:
        """
        Get remaining cooldown time in seconds.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID
            alert_id: Alert ID
            
        Returns:
            Remaining seconds, -2 if key doesn't exist, -1 if no TTL
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        key = self._build_scope_key(
            self.PREFIX_COOLDOWN,
            manager_id,
            user_id,
            mission_id,
            alert_id
        )
        
        return await self.redis_client.ttl(key)
    
    # =========================================================================
    # Acknowledgment Operations
    # =========================================================================
    
    async def set_acknowledgment(
        self,
        manager_id: str,
        user_id: str,
        alert_id: str,
        acknowledged_at: datetime = None
    ) -> datetime:
        """
        Set acknowledgment for an alert.
        Note: Acknowledgments are not mission-scoped for persistence.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            alert_id: Alert ID
            acknowledged_at: Timestamp (defaults to now)
            
        Returns:
            The acknowledgment timestamp
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        key = self._build_ack_key(manager_id, user_id, alert_id)
        ack_time = acknowledged_at or utc_now()
        
        try:
            await self.redis_client.set(key, ack_time.isoformat())
            logger.info(f"✓ Set acknowledgment: {key}")
            return ack_time
        except Exception as e:
            logger.error(f"✗ Failed to set acknowledgment: {e}")
            raise
    
    async def get_acknowledgment(
        self,
        manager_id: str,
        user_id: str,
        alert_id: str
    ) -> Optional[datetime]:
        """
        Get acknowledgment timestamp for an alert.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            alert_id: Alert ID
            
        Returns:
            Acknowledgment datetime if acknowledged, None otherwise
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        key = self._build_ack_key(manager_id, user_id, alert_id)
        result = await self.redis_client.get(key)
        
        if result:
            try:
                return datetime.fromisoformat(result)
            except Exception as e:
                logger.error(f"Failed to parse acknowledgment timestamp: {e}")
        
        return None
    
    async def clear_acknowledgment(
        self,
        manager_id: str,
        user_id: str,
        alert_id: str
    ) -> bool:
        """
        Clear acknowledgment for an alert.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            alert_id: Alert ID
            
        Returns:
            True if cleared, False if not found
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        key = self._build_ack_key(manager_id, user_id, alert_id)
        deleted = await self.redis_client.delete(key)
        
        if deleted:
            logger.info(f"✓ Cleared acknowledgment: {key}")
        
        return bool(deleted)
    
    # =========================================================================
    # Event Publishing Operations
    # =========================================================================
    
    async def publish_alert_event(self, event: AlertEvent) -> int:
        """
        Publish an alert event to Redis Pub/Sub for real-time notifications.
        
        Args:
            event: The AlertEvent to publish
            
        Returns:
            Number of subscribers that received the message
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        try:
            event_json = event.model_dump_json()
            subscribers = await self.redis_client.publish(self.PUBSUB_CHANNEL, event_json)
            logger.debug(f"Published alert event to {subscribers} subscribers: {event.event_type.value}")
            return subscribers
        except Exception as e:
            logger.error(f"Failed to publish alert event: {e}")
            raise
    
    async def queue_alert_event(self, event: AlertEvent) -> None:
        """
        Queue an alert event for processing by Influx Publisher.
        Uses Redis list as a FIFO queue.
        
        Args:
            event: The AlertEvent to queue
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        try:
            event_json = event.model_dump_json()
            await self.redis_client.rpush(self.QUEUE_ALERT_EVENTS, event_json)
            logger.debug(f"Queued alert event for InfluxDB: {event.event_type.value}")
        except Exception as e:
            logger.error(f"Failed to queue alert event: {e}")
            raise
    
    async def dequeue_alert_event(self, timeout: int = 0) -> Optional[AlertEvent]:
        """
        Dequeue an alert event for processing.
        
        Args:
            timeout: Blocking timeout in seconds (0 for non-blocking)
            
        Returns:
            AlertEvent if available, None otherwise
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        try:
            if timeout > 0:
                result = await self.redis_client.blpop(self.QUEUE_ALERT_EVENTS, timeout)
                if result:
                    _, event_json = result
                    return AlertEvent.model_validate_json(event_json)
            else:
                event_json = await self.redis_client.lpop(self.QUEUE_ALERT_EVENTS)
                if event_json:
                    return AlertEvent.model_validate_json(event_json)
            
            return None
        except Exception as e:
            logger.error(f"Failed to dequeue alert event: {e}")
            raise
    
    async def get_queue_length(self) -> int:
        """
        Get the number of events in the alert events queue.
        
        Returns:
            Queue length
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        return await self.redis_client.llen(self.QUEUE_ALERT_EVENTS)
    
    # =========================================================================
    # Cleanup Operations
    # =========================================================================
    
    async def clear_all_alert_data_for_mission(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str
    ) -> int:
        """
        Clear all alert-related data for a specific mission.
        Useful when a mission is deactivated.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID
            
        Returns:
            Number of keys deleted
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        # Patterns for all alert-related keys for this mission
        patterns = [
            f"{self.PREFIX_ACTIVE}:{manager_id}:{user_id}:{mission_id}:*",
            f"{self.PREFIX_PENDING_ACTIVATION}:{manager_id}:{user_id}:{mission_id}:*",
            f"{self.PREFIX_PENDING_DEACTIVATION}:{manager_id}:{user_id}:{mission_id}:*",
            f"{self.PREFIX_COOLDOWN}:{manager_id}:{user_id}:{mission_id}:*",
        ]
        
        total_deleted = 0
        
        for pattern in patterns:
            keys = await self.redis_client.keys(pattern)
            if keys:
                deleted = await self.redis_client.delete(*keys)
                total_deleted += deleted
        
        if total_deleted:
            logger.warning(f"Cleared {total_deleted} alert keys for mission {mission_id}")
        
        return total_deleted
    
    async def get_alert_state_summary(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str,
        alert_id: str
    ) -> Dict[str, Any]:
        """
        Get a summary of all state information for an alert.
        Useful for debugging and monitoring.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID
            alert_id: Alert ID
            
        Returns:
            Dictionary with all state information
        """
        active = await self.get_active_alert(manager_id, user_id, mission_id, alert_id)
        pending_act = await self.get_pending_activation(manager_id, user_id, mission_id, alert_id)
        pending_deact = await self.get_pending_deactivation(manager_id, user_id, mission_id, alert_id)
        in_cooldown = await self.is_in_cooldown(manager_id, user_id, mission_id, alert_id)
        cooldown_ttl = await self.get_cooldown_ttl(manager_id, user_id, mission_id, alert_id) if in_cooldown else None
        ack = await self.get_acknowledgment(manager_id, user_id, alert_id)
        
        return {
            "alert_id": alert_id,
            "manager_id": manager_id,
            "user_id": user_id,
            "mission_id": mission_id,
            "is_active": active is not None,
            "active_alert": active.model_dump() if active else None,
            "pending_activation": pending_act,
            "pending_deactivation": pending_deact,
            "in_cooldown": in_cooldown,
            "cooldown_ttl_seconds": cooldown_ttl,
            "acknowledged": ack is not None,
            "acknowledged_at": ack.isoformat() if ack else None,
        }
