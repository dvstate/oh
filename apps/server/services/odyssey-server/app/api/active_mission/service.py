"""
Active Mission Service for business logic.
Handles mission validation, constraint enforcement, and business rules.
"""

from typing import Optional
from datetime import datetime

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))

from shared.core.redis_manager import RedisManager
from shared.models import ActiveMission, ServerMission
from shared.utils.logging_utils import setup_logging
from .repository import ActiveMissionRepository, ActiveMissionData


class ActiveMissionError(Exception):
    """Base exception for active mission operations"""
    pass


class MissionAlreadyActiveError(ActiveMissionError):
    """Raised when trying to activate a mission when one is already active"""
    def __init__(self, current_mission_id: str, activated_at: str):
        self.current_mission_id = current_mission_id
        self.activated_at = activated_at
        super().__init__(f"User already has an active mission: {current_mission_id}")


class NoActiveMissionError(ActiveMissionError):
    """Raised when trying to deactivate when no mission is active"""
    pass


class MissionNotFoundError(ActiveMissionError):
    """Raised when mission doesn't exist or doesn't belong to user"""
    pass


class ActiveMissionService:
    """
    Service layer for active mission management.
    Handles business logic, validation, and constraint enforcement.
    """
    
    def __init__(self, redis_manager: RedisManager):
        self.repository = ActiveMissionRepository(redis_manager)
        self.logger = setup_logging("active-mission-service")
    
    async def get_active_mission(self, manager_id: str, user_id: str) -> Optional[ActiveMission]:
        """
        Get active mission for specific manager:user combination.
        Returns ActiveMission object or None if no active mission.
        """
        try:
            active_mission_data = await self.repository.get_active_mission(manager_id, user_id)
            
            if not active_mission_data:
                self.logger.debug(f"No active mission for {manager_id}:{user_id}")
                return None
            
            return active_mission_data.to_active_mission()
            
        except Exception as e:
            self.logger.error(f"Failed to get active mission for {manager_id}:{user_id}: {e}")
            raise
    
    async def set_active_mission(self, manager_id: str, user_id: str, mission_id: str, mission: ServerMission) -> ActiveMission:
        """
        Set active mission for specific manager:user combination.
        Enforces constraint: only one active mission per manager:user.
        
        Args:
            manager_id: Manager identifier
            user_id: User identifier  
            mission_id: Mission identifier to activate
            mission: Complete mission data
            
        Returns:
            ActiveMission object
            
        Raises:
            MissionAlreadyActiveError: If user already has an active mission
            MissionNotFoundError: If mission validation fails
        """
        try:
            # Validate mission ID matches the provided mission
            if mission.id != mission_id:
                raise MissionNotFoundError(f"Mission ID mismatch: expected {mission_id}, got {mission.id}")
            
            # Check for existing active mission (constraint enforcement)
            existing_mission = await self.repository.get_active_mission(manager_id, user_id)
            if existing_mission:
                raise MissionAlreadyActiveError(
                    existing_mission.mission_id,
                    existing_mission.activated_at
                )
            
            # Set the active mission
            active_mission_data = await self.repository.set_active_mission(
                manager_id, user_id, mission_id, mission
            )
            
            self.logger.info(f"Activated mission {mission_id} for {manager_id}:{user_id}")
            return active_mission_data.to_active_mission()
            
        except (MissionAlreadyActiveError, MissionNotFoundError):
            # Re-raise business logic exceptions
            raise
        except Exception as e:
            self.logger.error(f"Failed to set active mission {mission_id} for {manager_id}:{user_id}: {e}")
            raise
    
    async def clear_active_mission(self, manager_id: str, user_id: str) -> str:
        """
        Clear active mission for specific manager:user combination.
        
        Args:
            manager_id: Manager identifier
            user_id: User identifier
            
        Returns:
            Deactivation timestamp (ISO 8601)
            
        Raises:
            NoActiveMissionError: If no active mission to deactivate
        """
        try:
            # Check if there's an active mission to clear
            has_active = await self.repository.has_active_mission(manager_id, user_id)
            if not has_active:
                raise NoActiveMissionError("No active mission to deactivate")
            
            # Clear the active mission
            cleared = await self.repository.clear_active_mission(manager_id, user_id)
            if not cleared:
                # This shouldn't happen given the check above, but handle it
                raise NoActiveMissionError("No active mission to deactivate")
            
            deactivated_at = datetime.utcnow().isoformat() + "Z"
            self.logger.info(f"Deactivated mission for {manager_id}:{user_id}")
            return deactivated_at
            
        except NoActiveMissionError:
            # Re-raise business logic exceptions
            raise
        except Exception as e:
            self.logger.error(f"Failed to clear active mission for {manager_id}:{user_id}: {e}")
            raise
    
    async def get_active_mission_with_details(self, manager_id: str, user_id: str) -> Optional[tuple[ActiveMission, ServerMission]]:
        """
        Get active mission with complete mission details.
        Returns tuple of (ActiveMission, ServerMission) or None if no active mission.
        """
        try:
            active_mission_data = await self.repository.get_active_mission(manager_id, user_id)
            
            if not active_mission_data:
                return None
            
            return (
                active_mission_data.to_active_mission(),
                active_mission_data.mission
            )
            
        except Exception as e:
            self.logger.error(f"Failed to get active mission details for {manager_id}:{user_id}: {e}")
            raise
