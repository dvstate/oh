"""
Alerts Service for managing alert operations.
Provides business logic for alert retrieval, acknowledgment, and history queries.
"""

from typing import List, Optional, Tuple
from datetime import datetime, timezone

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))

from shared.core.redis_manager import RedisManager
from shared.services.alert_cache_service import AlertCacheService
from shared.models import (
    ActiveAlert,
    ActiveAlertWithAck,
    AlertsResponse,
    AcknowledgeAlertResponse,
    AlertHistoryResponse,
    AlertEvent,
    AlertSeverity,
)
from shared.utils.logging_utils import setup_logging
from app.api.active_mission.repository import ActiveMissionRepository


logger = setup_logging("alerts-service")


def utc_now() -> datetime:
    """Get current UTC datetime with timezone info"""
    return datetime.now(timezone.utc)


class AlertsService:
    """
    Service for managing alerts.
    Provides functionality for:
    - Retrieving active alerts with acknowledgment status
    - Acknowledging and unacknowledging alerts
    - Querying alert history from InfluxDB
    """
    
    def __init__(self, redis_manager: RedisManager):
        """
        Initialize AlertsService.
        
        Args:
            redis_manager: RedisManager instance for Redis operations
        """
        self.redis_manager = redis_manager
        self.redis_client = redis_manager.redis_client
        self.alert_cache_service = AlertCacheService(redis_manager)
        self.active_mission_repo = ActiveMissionRepository(redis_manager)
        self.logger = logger
    
    async def get_active_alerts(
        self,
        manager_id: str,
        user_id: str
    ) -> AlertsResponse:
        """
        Get all active alerts for the authenticated user's active mission.
        
        Args:
            manager_id: Manager ID from JWT
            user_id: User ID from JWT
            
        Returns:
            AlertsResponse containing active alerts with acknowledgment status
        """
        try:
            # Get active mission for this user
            active_mission_data = await self.active_mission_repo.get_active_mission(
                manager_id, user_id
            )
            
            if not active_mission_data:
                self.logger.debug(f"No active mission for {manager_id}:{user_id}")
                return AlertsResponse(
                    alerts=[],
                    total_count=0,
                    unacknowledged_count=0
                )
            
            mission_id = active_mission_data.mission_id
            
            # Get all active alerts for this mission
            active_alerts = await self.alert_cache_service.get_active_alerts_for_mission(
                manager_id, user_id, mission_id
            )
            
            # Build response with acknowledgment status
            alerts_with_ack: List[ActiveAlertWithAck] = []
            unacknowledged_count = 0
            
            for alert in active_alerts:
                # Check if this alert is acknowledged
                ack_time = await self.alert_cache_service.get_acknowledgment(
                    manager_id, user_id, alert.alert_id
                )
                
                alert_with_ack = ActiveAlertWithAck(
                    alert=alert,
                    acknowledged=ack_time is not None,
                    acknowledged_at=ack_time
                )
                alerts_with_ack.append(alert_with_ack)
                
                if ack_time is None:
                    unacknowledged_count += 1
            
            # Sort by severity (Emergency > Critical > Warning > Info), then by triggered_at
            severity_order = {
                AlertSeverity.EMERGENCY: 0,
                AlertSeverity.CRITICAL: 1,
                AlertSeverity.WARNING: 2,
                AlertSeverity.INFO: 3,
            }
            
            alerts_with_ack.sort(
                key=lambda a: (
                    severity_order.get(a.alert.severity, 99),
                    a.alert.triggered_at
                )
            )
            
            self.logger.info(
                f"Retrieved {len(alerts_with_ack)} active alerts for "
                f"{manager_id}:{user_id}:{mission_id} "
                f"({unacknowledged_count} unacknowledged)"
            )
            
            return AlertsResponse(
                alerts=alerts_with_ack,
                total_count=len(alerts_with_ack),
                unacknowledged_count=unacknowledged_count
            )
            
        except Exception as e:
            self.logger.error(f"Failed to get active alerts for {manager_id}:{user_id}: {e}")
            raise
    
    async def acknowledge_alert(
        self,
        manager_id: str,
        user_id: str,
        alert_id: str
    ) -> Tuple[bool, Optional[AcknowledgeAlertResponse], Optional[str]]:
        """
        Acknowledge an alert.
        
        Args:
            manager_id: Manager ID from JWT
            user_id: User ID from JWT
            alert_id: Alert ID to acknowledge
            
        Returns:
            Tuple of (success, response, error_message)
        """
        try:
            # Get active mission to verify the alert belongs to user's mission
            active_mission_data = await self.active_mission_repo.get_active_mission(
                manager_id, user_id
            )
            
            if not active_mission_data:
                return False, None, "No active mission found"
            
            mission_id = active_mission_data.mission_id
            
            # Verify the alert exists and is active
            active_alert = await self.alert_cache_service.get_active_alert(
                manager_id, user_id, mission_id, alert_id
            )
            
            if not active_alert:
                return False, None, f"Alert '{alert_id}' not found or not active"
            
            # Set acknowledgment
            ack_time = await self.alert_cache_service.set_acknowledgment(
                manager_id, user_id, alert_id
            )
            
            self.logger.info(f"Alert '{alert_id}' acknowledged by {manager_id}:{user_id}")
            
            return True, AcknowledgeAlertResponse(
                success=True,
                alert_id=alert_id,
                acknowledged_at=ack_time
            ), None
            
        except Exception as e:
            self.logger.error(
                f"Failed to acknowledge alert '{alert_id}' for {manager_id}:{user_id}: {e}"
            )
            return False, None, str(e)
    
    async def remove_acknowledgment(
        self,
        manager_id: str,
        user_id: str,
        alert_id: str
    ) -> Tuple[bool, Optional[str]]:
        """
        Remove acknowledgment from an alert.
        
        Args:
            manager_id: Manager ID from JWT
            user_id: User ID from JWT
            alert_id: Alert ID to unacknowledge
            
        Returns:
            Tuple of (success, error_message)
        """
        try:
            # Get active mission to verify context
            active_mission_data = await self.active_mission_repo.get_active_mission(
                manager_id, user_id
            )
            
            if not active_mission_data:
                return False, "No active mission found"
            
            mission_id = active_mission_data.mission_id
            
            # Verify the alert exists and is active
            active_alert = await self.alert_cache_service.get_active_alert(
                manager_id, user_id, mission_id, alert_id
            )
            
            if not active_alert:
                return False, f"Alert '{alert_id}' not found or not active"
            
            # Check if acknowledgment exists
            existing_ack = await self.alert_cache_service.get_acknowledgment(
                manager_id, user_id, alert_id
            )
            
            if not existing_ack:
                return False, f"Alert '{alert_id}' is not acknowledged"
            
            # Clear acknowledgment
            cleared = await self.alert_cache_service.clear_acknowledgment(
                manager_id, user_id, alert_id
            )
            
            if cleared:
                self.logger.info(
                    f"Acknowledgment removed for alert '{alert_id}' by {manager_id}:{user_id}"
                )
                return True, None
            else:
                return False, "Failed to remove acknowledgment"
            
        except Exception as e:
            self.logger.error(
                f"Failed to remove acknowledgment for alert '{alert_id}' "
                f"for {manager_id}:{user_id}: {e}"
            )
            return False, str(e)
    
    async def get_alert_history(
        self,
        manager_id: str,
        user_id: str,
        start_time: Optional[datetime] = None,
        end_time: Optional[datetime] = None,
        severity: Optional[AlertSeverity] = None,
        system: Optional[str] = None,
        limit: int = 100
    ) -> AlertHistoryResponse:
        """
        Get historical alert events from InfluxDB.
        
        Args:
            manager_id: Manager ID from JWT
            user_id: User ID from JWT
            start_time: Start of time range (optional)
            end_time: End of time range (optional)
            severity: Filter by severity (optional)
            system: Filter by system name (optional)
            limit: Maximum results to return
            
        Returns:
            AlertHistoryResponse containing historical alert events
            
        Note:
            This method requires InfluxDB client integration.
            Currently returns empty results as placeholder.
        """
        try:
            # Get active mission
            active_mission_data = await self.active_mission_repo.get_active_mission(
                manager_id, user_id
            )
            
            if not active_mission_data:
                self.logger.debug(f"No active mission for {manager_id}:{user_id}")
                return AlertHistoryResponse(
                    events=[],
                    total_count=0
                )
            
            mission_id = active_mission_data.mission_id
            
            # TODO: Implement InfluxDB query for alert history
            # This requires InfluxDB client configuration in Odyssey Server
            # For now, return empty results
            #
            # Example Flux query structure:
            # from(bucket: "sensor_data")
            #   |> range(start: start_time, stop: end_time)
            #   |> filter(fn: (r) => r._measurement == "alert_events")
            #   |> filter(fn: (r) => r.manager_id == manager_id)
            #   |> filter(fn: (r) => r.user_id == user_id)
            #   |> filter(fn: (r) => r.mission_id == mission_id)
            #   |> limit(n: limit)
            
            self.logger.info(
                f"Alert history query for {manager_id}:{user_id}:{mission_id} "
                f"(start={start_time}, end={end_time}, severity={severity}, "
                f"system={system}, limit={limit})"
            )
            
            # Placeholder: Return empty results
            # Full implementation requires InfluxDB client setup
            return AlertHistoryResponse(
                events=[],
                total_count=0
            )
            
        except Exception as e:
            self.logger.error(
                f"Failed to get alert history for {manager_id}:{user_id}: {e}"
            )
            raise
    
    async def get_alert_by_id(
        self,
        manager_id: str,
        user_id: str,
        alert_id: str
    ) -> Optional[ActiveAlertWithAck]:
        """
        Get a specific alert by ID with acknowledgment status.
        
        Args:
            manager_id: Manager ID from JWT
            user_id: User ID from JWT
            alert_id: Alert ID to retrieve
            
        Returns:
            ActiveAlertWithAck if found, None otherwise
        """
        try:
            # Get active mission
            active_mission_data = await self.active_mission_repo.get_active_mission(
                manager_id, user_id
            )
            
            if not active_mission_data:
                return None
            
            mission_id = active_mission_data.mission_id
            
            # Get the alert
            alert = await self.alert_cache_service.get_active_alert(
                manager_id, user_id, mission_id, alert_id
            )
            
            if not alert:
                return None
            
            # Get acknowledgment status
            ack_time = await self.alert_cache_service.get_acknowledgment(
                manager_id, user_id, alert_id
            )
            
            return ActiveAlertWithAck(
                alert=alert,
                acknowledged=ack_time is not None,
                acknowledged_at=ack_time
            )
            
        except Exception as e:
            self.logger.error(
                f"Failed to get alert '{alert_id}' for {manager_id}:{user_id}: {e}"
            )
            return None
