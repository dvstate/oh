"""
Health Checks Service for retrieving computed health check scores.
"""

from app.api.active_mission.repository import ActiveMissionRepository
from shared.utils.logging_utils import setup_logging
from shared.services.health_check_cache_service import HealthCheckCacheService
from shared.models import HealthCheckResult, MissionHealthChecksResponse
from shared.core.redis_manager import RedisManager
from typing import List, Optional, Dict
from collections import defaultdict
from datetime import datetime, timezone

import sys
import os
sys.path.append(os.path.join(
    os.path.dirname(__file__), '..', '..', '..', '..'))


logger = setup_logging("health-checks-service")


class HealthChecksService:
    """
    Service for retrieving health check scores from Redis.
    """

    def __init__(self, redis_manager: RedisManager):
        self.redis_manager = redis_manager
        self.redis_client = redis_manager.redis_client
        self.active_mission_repo = ActiveMissionRepository(redis_manager)
        self.logger = logger

    async def get_health_checks_for_mission(
        self,
        manager_id: str,
        user_id: str
    ) -> Optional[MissionHealthChecksResponse]:
        """
        Get health check results for the active mission of a specific manager:user.
        Returns detailed results with ruleResults for frontend drill-down.

        Args:
            manager_id: Manager ID
            user_id: User ID

        Returns:
            MissionHealthChecksResponse with health check results, or None if no active mission
        """
        try:
            # Get active mission for this manager:user
            active_mission_data = await self.active_mission_repo.get_active_mission(manager_id, user_id)

            if not active_mission_data:
                self.logger.debug(
                    f"No active mission found for {manager_id}:{user_id}")
                return None

            mission_id = active_mission_data.mission_id

            # Get all health checks for this mission using the cache pattern
            pattern = f"health_check:{manager_id}:{user_id}:{mission_id}:*"
            keys = await self.redis_client.keys(pattern)

            health_checks: List[HealthCheckResult] = []
            for key in keys:
                result_json = await self.redis_client.get(key)
                if result_json:
                    try:
                        result = HealthCheckResult.model_validate_json(
                            result_json)
                        health_checks.append(result)
                    except Exception as e:
                        key_str = key if isinstance(
                            key, str) else key.decode('utf-8')
                        self.logger.error(
                            f"Failed to parse health check result for key {key_str}: {e}")

            response = MissionHealthChecksResponse(
                managerId=manager_id,
                userId=user_id,
                missionId=mission_id,
                healthChecks=health_checks,
                timestamp=datetime.now(
                    timezone.utc).isoformat().replace('+00:00', 'Z')
            )

            self.logger.info(
                f"Retrieved {len(health_checks)} health checks for mission {mission_id}")
            return response

        except Exception as e:
            self.logger.error(
                f"Failed to get health checks for mission {manager_id}:{user_id}: {e}")
            raise

    async def get_all_health_checks(self) -> List[MissionHealthChecksResponse]:
        """
        Get all health check results grouped by mission.

        Returns:
            List of MissionHealthChecksResponse objects, one per mission
        """
        try:
            # Get all health check keys from Redis
            keys = await self.redis_client.keys("health_check:*")

            if not keys:
                self.logger.debug("No health checks found in Redis")
                return []

            # Group health checks by mission (manager:user:mission)
            mission_groups: Dict[tuple,
                                 List[HealthCheckResult]] = defaultdict(list)

            for key in keys:
                # Parse key: health_check:{manager_id}:{user_id}:{mission_id}:{health_check_id}
                key_str = key if isinstance(key, str) else key.decode('utf-8')
                parts = key_str.split(':')

                if len(parts) != 5:
                    self.logger.warning(
                        f"Skipping malformed key: {key_str}")
                    continue

                manager_id = parts[1]
                user_id = parts[2]
                mission_id = parts[3]

                # Get the health check result
                result_json = await self.redis_client.get(key)
                if result_json:
                    try:
                        result = HealthCheckResult.model_validate_json(
                            result_json)
                        mission_key = (manager_id, user_id, mission_id)
                        mission_groups[mission_key].append(result)
                    except Exception as e:
                        self.logger.error(
                            f"Failed to parse health check result for key {key_str}: {e}")

            # Convert grouped data to MissionHealthChecksResponse objects
            results = []
            timestamp = datetime.now(
                timezone.utc).isoformat().replace('+00:00', 'Z')
            for (manager_id, user_id, mission_id), health_checks in mission_groups.items():
                response = MissionHealthChecksResponse(
                    managerId=manager_id,
                    userId=user_id,
                    missionId=mission_id,
                    healthChecks=health_checks,
                    timestamp=timestamp
                )
                results.append(response)

            self.logger.info(
                f"Retrieved health checks for {len(results)} missions")
            return results

        except Exception as e:
            self.logger.error(f"Failed to get all health checks: {e}")
            raise
