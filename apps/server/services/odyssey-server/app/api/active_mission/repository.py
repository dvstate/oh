"""
Active Mission Repository for Redis data access.
Handles storage and retrieval of active missions with manager:user scoping.
"""

import json
from typing import Optional
from datetime import datetime

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))

from shared.core.redis_manager import RedisManager
from shared.models import ActiveMission, ServerMission
from shared.utils.logging_utils import setup_logging


class ActiveMissionData:
    """
    Complete active mission data including the mission details.
    """
    def __init__(self, mission_id: str, activated_at: str, mission: ServerMission):
        self.mission_id = mission_id
        self.activated_at = activated_at
        self.mission = mission
    
    def to_active_mission(self) -> ActiveMission:
        """Convert to ActiveMission model for API responses"""
        return ActiveMission(
            missionId=self.mission_id,
            activatedAt=self.activated_at
        )
    
    def to_dict(self) -> dict:
        """Convert to dictionary for Redis storage"""
        return {
            "missionId": self.mission_id,
            "activatedAt": self.activated_at,
            "mission": self.mission.model_dump()
        }
    
    @classmethod
    def from_dict(cls, data: dict) -> "ActiveMissionData":
        """Create from dictionary loaded from Redis"""
        return cls(
            mission_id=data["missionId"],
            activated_at=data["activatedAt"],
            mission=ServerMission.model_validate(data["mission"])
        )


class ActiveMissionRepository:
    """
    Repository for managing active missions in Redis.
    Stores complete mission data with the active mission for simplicity.
    """
    
    def __init__(self, redis_manager: RedisManager):
        self.redis_manager = redis_manager
        self.redis_client = redis_manager.redis_client
        self.key_prefix = "active_mission"
        self.logger = setup_logging("active-mission-repository")
    
    def _get_active_mission_key(self, manager_id: str, user_id: str) -> str:
        """Generate Redis key for active mission storage"""
        return f"{self.key_prefix}:{manager_id}:{user_id}"
    
    async def get_active_mission(self, manager_id: str, user_id: str) -> Optional[ActiveMissionData]:
        """
        Get active mission for specific manager:user combination.
        Returns ActiveMissionData object or None if no active mission.
        """
        try:
            key = self._get_active_mission_key(manager_id, user_id)
            data = await self.redis_client.get(key)
            
            if not data:
                self.logger.debug(f"No active mission found for {manager_id}:{user_id}")
                return None
            
            mission_data = json.loads(data)
            active_mission_data = ActiveMissionData.from_dict(mission_data)
            self.logger.debug(f"Retrieved active mission {active_mission_data.mission_id} for {manager_id}:{user_id}")
            return active_mission_data
            
        except Exception as e:
            self.logger.error(f"Failed to get active mission for {manager_id}:{user_id}: {e}")
            return None
    
    async def set_active_mission(self, manager_id: str, user_id: str, mission_id: str, mission: ServerMission) -> ActiveMissionData:
        """
        Set active mission for specific manager:user combination.
        Stores the complete mission data with the active mission.
        Returns the created ActiveMissionData object.
        """
        try:
            activated_at = datetime.utcnow().isoformat() + "Z"
            active_mission_data = ActiveMissionData(mission_id, activated_at, mission)
            
            key = self._get_active_mission_key(manager_id, user_id)
            await self.redis_client.set(key, json.dumps(active_mission_data.to_dict()))
            
            self.logger.info(f"Set active mission {mission_id} for {manager_id}:{user_id}")
            return active_mission_data
            
        except Exception as e:
            self.logger.error(f"Failed to set active mission {mission_id} for {manager_id}:{user_id}: {e}")
            raise
    
    async def clear_active_mission(self, manager_id: str, user_id: str) -> bool:
        """
        Clear active mission for specific manager:user combination.
        Returns True if mission was cleared, False if no mission was active.
        """
        try:
            key = self._get_active_mission_key(manager_id, user_id)
            result = await self.redis_client.delete(key)
            
            if result > 0:
                self.logger.info(f"Cleared active mission for {manager_id}:{user_id}")
                return True
            else:
                self.logger.debug(f"No active mission to clear for {manager_id}:{user_id}")
                return False
                
        except Exception as e:
            self.logger.error(f"Failed to clear active mission for {manager_id}:{user_id}: {e}")
            raise
    
    async def has_active_mission(self, manager_id: str, user_id: str) -> bool:
        """
        Check if user has an active mission.
        Returns True if active mission exists, False otherwise.
        """
        try:
            key = self._get_active_mission_key(manager_id, user_id)
            exists = await self.redis_client.exists(key)
            return bool(exists)
            
        except Exception as e:
            self.logger.error(f"Failed to check active mission existence for {manager_id}:{user_id}: {e}")
            return False
