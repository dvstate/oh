"""
Mission Discovery Service for Health Check Workers.
Handles discovery and management of active missions and their health checks.
"""

import json
import logging
from typing import Dict, List, Optional, Set
from datetime import datetime

from ..core.redis_manager import RedisManager
from ..models import HealthCheck, ServerMission, AlertRule
from ..utils.logging_utils import setup_logging


class MissionHealthChecks:
    """
    Container for health checks and alert rules associated with a specific mission.
    Provides scoping context for health check and alert processing.
    """

    def __init__(self, manager_id: str, user_id: str, mission_id: str, mission: ServerMission):
        self.manager_id = manager_id
        self.user_id = user_id
        self.mission_id = mission_id
        self.mission = mission
        self.activated_at = datetime.utcnow()
        self.health_checks: List[HealthCheck] = []
        self.alert_rules: List[AlertRule] = []
        self._load_health_checks()
        self._load_alert_rules()

    def _load_health_checks(self):
        """Load health checks from mission data."""
        if not self.mission.healthChecks:
            return

        # mission.healthChecks already contains HealthCheck objects - use them directly
        try:
            self.health_checks = list(self.mission.healthChecks)
            logging.info(
                f"Loaded {len(self.health_checks)} health checks for mission {self.mission_id}")
        except Exception as e:
            logging.error(
                f"Failed to load health checks from mission {self.mission_id}: {e}")

    def _load_alert_rules(self):
        """Load alert rules from mission data."""
        if not self.mission.alerts:
            return

        # mission.alerts already contains AlertRule objects - use them directly
        try:
            self.alert_rules = list(self.mission.alerts)
            logging.info(
                f"Loaded {len(self.alert_rules)} alert rules for mission {self.mission_id}")
        except Exception as e:
            logging.error(
                f"Failed to load alert rules from mission {self.mission_id}: {e}")

    def get_mission_key(self) -> str:
        """Get unique key for this mission combination."""
        return f"{self.manager_id}:{self.user_id}:{self.mission_id}"

    def get_scoped_health_check_id(self, health_check_id: str) -> str:
        """Get scoped health check ID that includes mission context."""
        return f"{self.manager_id}:{self.user_id}:{self.mission_id}:{health_check_id}"

    def get_scoped_alert_id(self, alert_id: str) -> str:
        """Get scoped alert ID that includes mission context."""
        return f"{self.manager_id}:{self.user_id}:{self.mission_id}:{alert_id}"

    def has_health_checks(self) -> bool:
        """Check if this mission has any health checks."""
        return len(self.health_checks) > 0

    def get_health_check_count(self) -> int:
        """Get count of health checks for this mission."""
        return len(self.health_checks)

    def get_mission_context(self) -> Dict[str, str]:
        """Get mission context dict for use with health check engine."""
        return {
            'manager_id': self.manager_id,
            'user_id': self.user_id,
            'mission_id': self.mission_id
        }


class MissionDiscoveryService:
    """
    Service for discovering and managing active missions for Health Check Workers.
    Polls Redis for active missions and manages health check rule lifecycle.
    """

    def __init__(self, redis_manager: RedisManager):
        self.redis_manager = redis_manager
        self.redis_client = redis_manager.redis_client
        self.active_mission_prefix = "active_mission"
        self.logger = setup_logging("mission-discovery-service")

        # Track discovered missions
        self.active_missions: Dict[str, MissionHealthChecks] = {}
        self.last_discovery_time = None

    async def discover_active_missions(self) -> Dict[str, MissionHealthChecks]:
        """
        Discover all active missions from Redis.
        Returns dictionary mapping mission keys to MissionHealthChecks objects.
        """
        try:
            if not self.redis_client:
                raise RuntimeError("Redis client not connected")

            # Get all active mission keys
            pattern = f"{self.active_mission_prefix}:*"
            keys = await self.redis_client.keys(pattern)

            discovered_missions = {}

            for key in keys:
                try:
                    # Parse manager_id:user_id from key
                    key_parts = key.replace(
                        f"{self.active_mission_prefix}:", "").split(":")
                    if len(key_parts) != 2:
                        self.logger.warning(
                            f"Invalid active mission key format: {key}")
                        continue

                    manager_id, user_id = key_parts

                    # Get mission data
                    data = await self.redis_client.get(key)
                    if not data:
                        continue

                    mission_data = json.loads(data)
                    mission_id = mission_data["missionId"]

                    # Create ServerMission object
                    mission = ServerMission.model_validate(
                        mission_data["mission"])

                    # Create MissionHealthChecks container
                    mission_health_checks = MissionHealthChecks(
                        manager_id=manager_id,
                        user_id=user_id,
                        mission_id=mission_id,
                        mission=mission
                    )

                    mission_key = mission_health_checks.get_mission_key()
                    discovered_missions[mission_key] = mission_health_checks

                    self.logger.debug(
                        f"Discovered active mission: {mission_key} with "
                        f"{len(mission_health_checks.health_checks)} health checks, "
                        f"{len(mission_health_checks.alert_rules)} alerts"
                    )

                except Exception as e:
                    self.logger.error(
                        f"Failed to process active mission key {key}: {e}")
                    continue

            self.last_discovery_time = datetime.utcnow()
            self.logger.info(
                f"Discovered {len(discovered_missions)} active missions")
            return discovered_missions

        except Exception as e:
            self.logger.error(f"Failed to discover active missions: {e}")
            return {}

    async def update_active_missions(self) -> tuple[Set[str], Set[str]]:
        """
        Update the active missions and return sets of added and removed mission keys.
        Returns tuple of (added_mission_keys, removed_mission_keys).
        """
        try:
            # Discover current active missions
            discovered_missions = await self.discover_active_missions()

            # Compare with previously known missions
            current_keys = set(self.active_missions.keys())
            discovered_keys = set(discovered_missions.keys())

            added_keys = discovered_keys - current_keys
            removed_keys = current_keys - discovered_keys

            # Update active missions
            self.active_missions = discovered_missions

            if added_keys:
                self.logger.info(f"Added missions: {list(added_keys)}")
            if removed_keys:
                self.logger.info(f"Removed missions: {list(removed_keys)}")

            return added_keys, removed_keys

        except Exception as e:
            self.logger.error(f"Failed to update active missions: {e}")
            return set(), set()

    def get_all_health_checks(self) -> List[tuple[HealthCheck, MissionHealthChecks]]:
        """
        Get all health checks from all active missions.
        Returns list of tuples (health_check, mission_context).
        """
        checks_with_context = []

        for mission_health_checks in self.active_missions.values():
            for health_check in mission_health_checks.health_checks:
                checks_with_context.append(
                    (health_check, mission_health_checks))

        return checks_with_context

    def get_mission_health_checks(self, mission_key: str) -> Optional[MissionHealthChecks]:
        """Get MissionHealthChecks by mission key."""
        return self.active_missions.get(mission_key)

    def get_health_check_count(self) -> int:
        """Get total number of health checks across all active missions."""
        return sum(len(mission.health_checks) for mission in self.active_missions.values())

    def get_mission_count(self) -> int:
        """Get number of active missions."""
        return len(self.active_missions)

    def get_all_alert_rules(self) -> List[tuple[AlertRule, MissionHealthChecks]]:
        """
        Get all alert rules from all active missions.
        Returns list of tuples (rule, mission_context).
        """
        rules_with_context = []

        for mission_health_checks in self.active_missions.values():
            for rule in mission_health_checks.alert_rules:
                rules_with_context.append((rule, mission_health_checks))

        return rules_with_context

    def get_alert_rule_count(self) -> int:
        """Get total number of alert rules across all active missions."""
        return sum(len(mission.alert_rules) for mission in self.active_missions.values())
