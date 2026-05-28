"""
Alert State Service - Manages alert state machine with anti-flapping logic.
Handles the lifecycle of alerts including pending activation/deactivation,
cooldown periods, and state transitions.
"""

import logging
from datetime import datetime, timezone
from typing import Optional, Dict, Any, List
from dataclasses import dataclass

from ..models import (
    AlertRule, AlertTriggerResult, ActiveAlert, AlertEvent,
    AlertEventType, AlertStateChange, AlertSeverity, TriggerContributor,
    SensorData
)
from .alert_cache_service import AlertCacheService


logger = logging.getLogger(__name__)


def utc_now() -> datetime:
    """Get current UTC datetime with timezone info"""
    return datetime.now(timezone.utc)


class AlertState:
    """Constants for alert states"""
    INACTIVE = "INACTIVE"
    PENDING_ACTIVATION = "PENDING_ACTIVATION"
    ACTIVE = "ACTIVE"
    PENDING_DEACTIVATION = "PENDING_DEACTIVATION"


@dataclass
class MissionContext:
    """Context information for a mission"""
    manager_id: str
    user_id: str
    mission_id: str


class AlertStateService:
    """
    Service for managing alert state transitions with anti-flapping logic.
    
    State Machine:
    
    INACTIVE --> (trigger) --> PENDING_ACTIVATION --> (delay elapsed) --> ACTIVE
        ^                              |                                     |
        |                      (no trigger)                          (no trigger)
        |                              |                                     |
        |                              v                                     v
        +<-------- (cooldown) <--- INACTIVE            PENDING_DEACTIVATION ---+
                                                               |
                                                       (trigger resumes)
                                                               |
                                                               v
                                                            ACTIVE
    """
    
    def __init__(self, alert_cache_service: AlertCacheService):
        """
        Initialize AlertStateService.
        
        Args:
            alert_cache_service: Service for Redis operations
        """
        self.cache = alert_cache_service
        self.logger = logging.getLogger(f"{__name__}.AlertStateService")
    
    async def process_alert_trigger(
        self,
        trigger_result: AlertTriggerResult,
        mission_context: MissionContext,
        sensor_data: Optional[SensorData] = None
    ) -> Optional[AlertStateChange]:
        """
        Process an alert trigger result and manage state transitions.
        
        This is the main entry point for the state machine. It determines
        the current state and calls the appropriate handler.
        
        Args:
            trigger_result: Result from AlertEngine evaluation
            mission_context: Mission context (manager, user, mission IDs)
            sensor_data: Original sensor data (for event logging)
            
        Returns:
            AlertStateChange if a state change occurred, None otherwise
        """
        rule = trigger_result.alert_rule
        alert_id = rule.id
        
        # Get current state
        current_state = await self._get_current_state(
            mission_context, alert_id
        )
        
        self.logger.debug(
            f"Processing alert {alert_id}: triggered={trigger_result.triggered}, "
            f"current_state={current_state}"
        )
        
        # Route to appropriate handler based on current state and trigger
        if trigger_result.triggered:
            return await self._handle_trigger(
                trigger_result, mission_context, current_state, sensor_data
            )
        else:
            return await self._handle_no_trigger(
                trigger_result, mission_context, current_state, sensor_data
            )
    
    async def _get_current_state(
        self,
        context: MissionContext,
        alert_id: str
    ) -> str:
        """
        Determine the current state of an alert.
        
        Args:
            context: Mission context
            alert_id: Alert ID
            
        Returns:
            Current state string
        """
        # Check if active
        active = await self.cache.get_active_alert(
            context.manager_id, context.user_id, context.mission_id, alert_id
        )
        if active:
            # Check if pending deactivation
            pending_deact = await self.cache.get_pending_deactivation(
                context.manager_id, context.user_id, context.mission_id, alert_id
            )
            if pending_deact:
                return AlertState.PENDING_DEACTIVATION
            return AlertState.ACTIVE
        
        # Check if pending activation
        pending_act = await self.cache.get_pending_activation(
            context.manager_id, context.user_id, context.mission_id, alert_id
        )
        if pending_act:
            return AlertState.PENDING_ACTIVATION
        
        return AlertState.INACTIVE
    
    # =========================================================================
    # Trigger Handlers (criteria met)
    # =========================================================================
    
    async def _handle_trigger(
        self,
        trigger_result: AlertTriggerResult,
        context: MissionContext,
        current_state: str,
        sensor_data: Optional[SensorData]
    ) -> Optional[AlertStateChange]:
        """Handle case when alert criteria ARE met."""
        
        if current_state == AlertState.INACTIVE:
            return await self._handle_trigger_when_inactive(
                trigger_result, context, sensor_data
            )
        elif current_state == AlertState.PENDING_ACTIVATION:
            return await self._handle_trigger_when_pending_activation(
                trigger_result, context, sensor_data
            )
        elif current_state == AlertState.ACTIVE:
            return await self._handle_trigger_when_active(
                trigger_result, context, sensor_data
            )
        elif current_state == AlertState.PENDING_DEACTIVATION:
            return await self._handle_trigger_when_pending_deactivation(
                trigger_result, context, sensor_data
            )
        
        return None
    
    async def _handle_trigger_when_inactive(
        self,
        trigger_result: AlertTriggerResult,
        context: MissionContext,
        sensor_data: Optional[SensorData]
    ) -> Optional[AlertStateChange]:
        """
        Handle trigger when alert is INACTIVE.
        
        Actions:
        - If in cooldown: do nothing
        - If activation_delay == 0: activate immediately
        - Else: set pending activation
        """
        rule = trigger_result.alert_rule
        alert_id = rule.id
        
        # Check cooldown
        in_cooldown = await self.cache.is_in_cooldown(
            context.manager_id, context.user_id, context.mission_id, alert_id
        )
        if in_cooldown:
            self.logger.debug(f"Alert {alert_id} in cooldown, ignoring trigger")
            return None
        
        now = utc_now()
        
        # Check if we need activation delay
        if rule.activationDelaySeconds == 0:
            # Activate immediately
            return await self._activate_alert(
                trigger_result, context, sensor_data, now
            )
        else:
            # Set pending activation
            trigger_data = self._serialize_trigger_data(trigger_result)
            await self.cache.set_pending_activation(
                context.manager_id, context.user_id, context.mission_id,
                alert_id, now, trigger_data
            )
            self.logger.info(
                f"Alert {alert_id} pending activation "
                f"(delay: {rule.activationDelaySeconds}s)"
            )
            return AlertStateChange(
                alert_id=alert_id,
                previous_state=AlertState.INACTIVE,
                new_state=AlertState.PENDING_ACTIVATION,
                event=None  # No event for pending state
            )
    
    async def _handle_trigger_when_pending_activation(
        self,
        trigger_result: AlertTriggerResult,
        context: MissionContext,
        sensor_data: Optional[SensorData]
    ) -> Optional[AlertStateChange]:
        """
        Handle trigger when alert is PENDING_ACTIVATION.
        
        Actions:
        - Check if activation delay has elapsed
        - If elapsed: activate
        - Else: continue waiting
        """
        rule = trigger_result.alert_rule
        alert_id = rule.id
        
        pending = await self.cache.get_pending_activation(
            context.manager_id, context.user_id, context.mission_id, alert_id
        )
        
        if not pending:
            # Inconsistent state, restart
            return await self._handle_trigger_when_inactive(
                trigger_result, context, sensor_data
            )
        
        since = datetime.fromisoformat(pending["since"])
        now = utc_now()
        elapsed = (now - since).total_seconds()
        
        if elapsed >= rule.activationDelaySeconds:
            # Delay elapsed, activate alert
            await self.cache.clear_pending_activation(
                context.manager_id, context.user_id, context.mission_id, alert_id
            )
            return await self._activate_alert(
                trigger_result, context, sensor_data, since
            )
        else:
            self.logger.debug(
                f"Alert {alert_id} waiting for activation "
                f"({elapsed:.1f}s / {rule.activationDelaySeconds}s)"
            )
            return None
    
    async def _handle_trigger_when_active(
        self,
        trigger_result: AlertTriggerResult,
        context: MissionContext,
        sensor_data: Optional[SensorData]
    ) -> Optional[AlertStateChange]:
        """
        Handle trigger when alert is ACTIVE.
        
        Actions:
        - Update last_evaluated_at timestamp
        - Optionally update trigger contributors
        """
        rule = trigger_result.alert_rule
        alert_id = rule.id
        now = utc_now()
        
        # Update evaluation time
        await self.cache.update_active_alert_evaluation_time(
            context.manager_id, context.user_id, context.mission_id,
            alert_id, now
        )
        
        self.logger.debug(f"Alert {alert_id} still active, updated evaluation time")
        return None
    
    async def _handle_trigger_when_pending_deactivation(
        self,
        trigger_result: AlertTriggerResult,
        context: MissionContext,
        sensor_data: Optional[SensorData]
    ) -> Optional[AlertStateChange]:
        """
        Handle trigger when alert is PENDING_DEACTIVATION.
        
        Actions:
        - Clear pending deactivation (trigger resumed)
        - Return to ACTIVE state
        """
        rule = trigger_result.alert_rule
        alert_id = rule.id
        
        await self.cache.clear_pending_deactivation(
            context.manager_id, context.user_id, context.mission_id, alert_id
        )
        
        # Update evaluation time
        await self.cache.update_active_alert_evaluation_time(
            context.manager_id, context.user_id, context.mission_id,
            alert_id, utc_now()
        )
        
        self.logger.info(f"Alert {alert_id} trigger resumed, cancelling deactivation")
        return AlertStateChange(
            alert_id=alert_id,
            previous_state=AlertState.PENDING_DEACTIVATION,
            new_state=AlertState.ACTIVE,
            event=None  # No event for cancelling deactivation
        )
    
    # =========================================================================
    # No Trigger Handlers (criteria not met)
    # =========================================================================
    
    async def _handle_no_trigger(
        self,
        trigger_result: AlertTriggerResult,
        context: MissionContext,
        current_state: str,
        sensor_data: Optional[SensorData]
    ) -> Optional[AlertStateChange]:
        """Handle case when alert criteria are NOT met."""
        
        if current_state == AlertState.INACTIVE:
            # Nothing to do
            return None
        elif current_state == AlertState.PENDING_ACTIVATION:
            return await self._handle_no_trigger_when_pending_activation(
                trigger_result, context, sensor_data
            )
        elif current_state == AlertState.ACTIVE:
            return await self._handle_no_trigger_when_active(
                trigger_result, context, sensor_data
            )
        elif current_state == AlertState.PENDING_DEACTIVATION:
            return await self._handle_no_trigger_when_pending_deactivation(
                trigger_result, context, sensor_data
            )
        
        return None
    
    async def _handle_no_trigger_when_pending_activation(
        self,
        trigger_result: AlertTriggerResult,
        context: MissionContext,
        sensor_data: Optional[SensorData]
    ) -> Optional[AlertStateChange]:
        """
        Handle no trigger when alert is PENDING_ACTIVATION.
        
        Actions:
        - Clear pending activation (condition cleared before delay)
        - Return to INACTIVE
        """
        alert_id = trigger_result.alert_rule.id
        
        await self.cache.clear_pending_activation(
            context.manager_id, context.user_id, context.mission_id, alert_id
        )
        
        self.logger.info(
            f"Alert {alert_id} condition cleared during activation delay, "
            "returning to inactive"
        )
        return AlertStateChange(
            alert_id=alert_id,
            previous_state=AlertState.PENDING_ACTIVATION,
            new_state=AlertState.INACTIVE,
            event=None
        )
    
    async def _handle_no_trigger_when_active(
        self,
        trigger_result: AlertTriggerResult,
        context: MissionContext,
        sensor_data: Optional[SensorData]
    ) -> Optional[AlertStateChange]:
        """
        Handle no trigger when alert is ACTIVE.
        
        Actions:
        - If deactivation_delay == 0: deactivate immediately
        - Else: set pending deactivation
        """
        rule = trigger_result.alert_rule
        alert_id = rule.id
        now = utc_now()
        
        if rule.deactivationDelaySeconds == 0:
            # Deactivate immediately
            return await self._deactivate_alert(
                trigger_result, context, sensor_data
            )
        else:
            # Set pending deactivation
            await self.cache.set_pending_deactivation(
                context.manager_id, context.user_id, context.mission_id,
                alert_id, now
            )
            self.logger.info(
                f"Alert {alert_id} condition cleared, pending deactivation "
                f"(delay: {rule.deactivationDelaySeconds}s)"
            )
            return AlertStateChange(
                alert_id=alert_id,
                previous_state=AlertState.ACTIVE,
                new_state=AlertState.PENDING_DEACTIVATION,
                event=None
            )
    
    async def _handle_no_trigger_when_pending_deactivation(
        self,
        trigger_result: AlertTriggerResult,
        context: MissionContext,
        sensor_data: Optional[SensorData]
    ) -> Optional[AlertStateChange]:
        """
        Handle no trigger when alert is PENDING_DEACTIVATION.
        
        Actions:
        - Check if deactivation delay has elapsed
        - If elapsed: deactivate
        - Else: continue waiting
        """
        rule = trigger_result.alert_rule
        alert_id = rule.id
        
        pending = await self.cache.get_pending_deactivation(
            context.manager_id, context.user_id, context.mission_id, alert_id
        )
        
        if not pending:
            # Inconsistent state, just deactivate
            return await self._deactivate_alert(
                trigger_result, context, sensor_data
            )
        
        since = datetime.fromisoformat(pending["since"])
        now = utc_now()
        elapsed = (now - since).total_seconds()
        
        if elapsed >= rule.deactivationDelaySeconds:
            # Delay elapsed, deactivate alert
            await self.cache.clear_pending_deactivation(
                context.manager_id, context.user_id, context.mission_id, alert_id
            )
            return await self._deactivate_alert(
                trigger_result, context, sensor_data
            )
        else:
            self.logger.debug(
                f"Alert {alert_id} waiting for deactivation "
                f"({elapsed:.1f}s / {rule.deactivationDelaySeconds}s)"
            )
            return None
    
    # =========================================================================
    # State Change Actions
    # =========================================================================
    
    async def _activate_alert(
        self,
        trigger_result: AlertTriggerResult,
        context: MissionContext,
        sensor_data: Optional[SensorData],
        triggered_at: datetime
    ) -> AlertStateChange:
        """
        Activate an alert.
        
        Actions:
        - Create ActiveAlert
        - Store in Redis
        - Create and publish ACTIVATED event
        - Queue event for InfluxDB
        """
        rule = trigger_result.alert_rule
        now = utc_now()
        
        # Create active alert
        active_alert = ActiveAlert(
            alert_id=rule.id,
            name=rule.name,
            severity=rule.severity,
            system=rule.system,
            message=trigger_result.message or rule.message,
            triggered_at=triggered_at,
            last_evaluated_at=now,
            trigger_contributors=trigger_result.contributors,
            logical_operator=rule.logicalOperator,
            manager_id=context.manager_id,
            user_id=context.user_id,
            mission_id=context.mission_id
        )
        
        # Store in Redis
        await self.cache.set_active_alert(active_alert)
        
        # Create event
        event = AlertEvent(
            event_type=AlertEventType.ACTIVATED,
            alert=active_alert,
            timestamp=now,
            sensor_data=sensor_data
        )
        
        # Publish to Pub/Sub for real-time notifications
        await self.cache.publish_alert_event(event)
        
        # Queue for InfluxDB
        await self.cache.queue_alert_event(event)
        
        self.logger.warning(
            f"🚨 ALERT ACTIVATED: {rule.id} [{rule.severity.value}] - "
            f"{active_alert.message}"
        )
        
        return AlertStateChange(
            alert_id=rule.id,
            previous_state=AlertState.INACTIVE,
            new_state=AlertState.ACTIVE,
            event=event
        )
    
    async def _deactivate_alert(
        self,
        trigger_result: AlertTriggerResult,
        context: MissionContext,
        sensor_data: Optional[SensorData]
    ) -> AlertStateChange:
        """
        Deactivate an alert.
        
        Actions:
        - Get current ActiveAlert for event
        - Remove from Redis
        - Set cooldown
        - Clear acknowledgment
        - Create and publish DEACTIVATED event
        - Queue event for InfluxDB
        """
        rule = trigger_result.alert_rule
        alert_id = rule.id
        now = utc_now()
        
        # Get current alert for event
        active_alert = await self.cache.get_active_alert(
            context.manager_id, context.user_id, context.mission_id, alert_id
        )
        
        if not active_alert:
            # Create a minimal alert for the event
            active_alert = ActiveAlert(
                alert_id=alert_id,
                name=rule.name,
                severity=rule.severity,
                system=rule.system,
                message=rule.message,
                triggered_at=now,
                last_evaluated_at=now,
                trigger_contributors=[],
                logical_operator=rule.logicalOperator,
                manager_id=context.manager_id,
                user_id=context.user_id,
                mission_id=context.mission_id
            )
        
        # Remove from Redis
        await self.cache.remove_active_alert(
            context.manager_id, context.user_id, context.mission_id, alert_id
        )
        
        # Set cooldown
        if rule.cooldownSeconds > 0:
            await self.cache.set_cooldown(
                context.manager_id, context.user_id, context.mission_id,
                alert_id, rule.cooldownSeconds
            )
        
        # Clear acknowledgment when alert deactivates
        await self.cache.clear_acknowledgment(
            context.manager_id, context.user_id, alert_id
        )
        
        # Create event
        event = AlertEvent(
            event_type=AlertEventType.DEACTIVATED,
            alert=active_alert,
            timestamp=now,
            sensor_data=sensor_data
        )
        
        # Publish to Pub/Sub
        await self.cache.publish_alert_event(event)
        
        # Queue for InfluxDB
        await self.cache.queue_alert_event(event)
        
        self.logger.info(
            f"✓ Alert deactivated: {alert_id} "
            f"(cooldown: {rule.cooldownSeconds}s)"
        )
        
        return AlertStateChange(
            alert_id=alert_id,
            previous_state=AlertState.ACTIVE,
            new_state=AlertState.INACTIVE,
            event=event
        )
    
    # =========================================================================
    # Utility Methods
    # =========================================================================
    
    def _serialize_trigger_data(self, trigger_result: AlertTriggerResult) -> Dict[str, Any]:
        """Serialize trigger data for storage in pending activation."""
        return {
            "message": trigger_result.message,
            "contributors": [
                {
                    "sensor_id": c.sensor_id,
                    "field_id": c.field_id,
                    "value": c.value,
                    "threshold": c.threshold,
                    "timestamp": c.timestamp.isoformat()
                }
                for c in trigger_result.contributors
            ]
        }
    
    async def get_alert_state(
        self,
        context: MissionContext,
        alert_id: str
    ) -> str:
        """
        Get the current state of an alert.
        
        Args:
            context: Mission context
            alert_id: Alert ID
            
        Returns:
            Current state string
        """
        return await self._get_current_state(context, alert_id)
    
    async def force_deactivate_alert(
        self,
        context: MissionContext,
        alert_id: str,
        rule: AlertRule
    ) -> Optional[AlertStateChange]:
        """
        Force deactivation of an alert (used for cleanup).
        
        Args:
            context: Mission context
            alert_id: Alert ID
            rule: Alert rule for cooldown settings
            
        Returns:
            AlertStateChange if deactivated
        """
        # Create a dummy trigger result
        trigger_result = AlertTriggerResult(
            triggered=False,
            alert_rule=rule,
            contributors=[],
            message=None
        )
        
        return await self._deactivate_alert(trigger_result, context, None)
