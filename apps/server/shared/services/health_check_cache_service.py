"""
Health check cache service for managing health check result caching.
Handles Redis-based caching of health check computation results.
"""

import logging
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone

from ..models import HealthCheckResult
from ..core.redis_manager import RedisManager


logger = logging.getLogger(__name__)


class HealthCheckCacheService:
    """
    Service for managing health check result caching operations.
    Provides high-level interface for health check data in Redis.
    """

    KEY_PREFIX = "health_check"

    def __init__(self, redis_manager: RedisManager):
        self.redis_manager = redis_manager
        self.redis_client = redis_manager.redis_client

    async def cache_health_check_result(self, result: HealthCheckResult) -> None:
        """
        Cache a health check result with mission scoping.

        Args:
            result: The health check result to cache
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")

        # Debug the result object
        logger.debug(
            f"Caching result: managerId={result.managerId}, userId={result.userId}, "
            f"missionId={result.missionId}, healthCheckId={result.healthCheckId}, "
            f"status={result.status.value}")

        # Check for None values that would create bad keys
        if not result.managerId or not result.userId or not result.missionId:
            logger.error(
                f"Missing mission scoping fields: managerId={result.managerId}, "
                f"userId={result.userId}, missionId={result.missionId}")
            raise ValueError(
                "HealthCheckResult must have managerId, userId, and missionId set for caching")

        # Use scoped key with mission context
        key = f"{self.KEY_PREFIX}:{result.managerId}:{result.userId}:{result.missionId}:{result.healthCheckId}"
        value = result.model_dump_json()

        try:
            await self.redis_client.set(key, value)
            logger.info(f"✓ Successfully cached health check result: {key}")
        except Exception as e:
            logger.error(
                f"✗ Failed to cache health check result to Redis: {e}")
            raise

    async def get_health_check_result(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str,
        health_check_id: str
    ) -> Optional[HealthCheckResult]:
        """
        Get a cached health check result by full key.

        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID
            health_check_id: Health check ID

        Returns:
            HealthCheckResult if found, None otherwise
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")

        key = f"{self.KEY_PREFIX}:{manager_id}:{user_id}:{mission_id}:{health_check_id}"
        result_json = await self.redis_client.get(key)

        if result_json:
            try:
                return HealthCheckResult.model_validate_json(result_json)
            except Exception as e:
                logger.error(f"Failed to parse health check result: {e}")

        return None

    async def get_all_health_check_results_for_mission(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str
    ) -> List[HealthCheckResult]:
        """
        Get all health check results for a specific mission.

        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID

        Returns:
            List of HealthCheckResult objects for the mission
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")

        pattern = f"{self.KEY_PREFIX}:{manager_id}:{user_id}:{mission_id}:*"
        keys = await self.redis_client.keys(pattern)
        results = []

        for key in keys:
            result_json = await self.redis_client.get(key)
            if result_json:
                try:
                    result = HealthCheckResult.model_validate_json(result_json)
                    results.append(result)
                except Exception as e:
                    logger.error(
                        f"Failed to parse health check result for key {key}: {e}")

        return results

    async def get_all_health_check_results(self) -> List[HealthCheckResult]:
        """
        Get all cached health check results.

        Returns:
            List of all HealthCheckResult objects in cache
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")

        keys = await self.redis_client.keys(f"{self.KEY_PREFIX}:*")
        results = []

        for key in keys:
            result_json = await self.redis_client.get(key)
            if result_json:
                try:
                    result = HealthCheckResult.model_validate_json(result_json)
                    results.append(result)
                except Exception as e:
                    logger.error(
                        f"Failed to parse health check result for key {key}: {e}")

        return results

    async def get_health_check_summary(self) -> Dict[str, Any]:
        """
        Get summary statistics for all health checks.

        Returns:
            Dictionary with health check statistics
        """
        all_results = await self.get_all_health_check_results()

        summary = {
            "total": len(all_results),
            "by_status": {
                "HEALTHY": 0,
                "DEGRADED": 0,
                "WARNING": 0,
                "CRITICAL": 0,
                "UNKNOWN": 0
            },
            "by_mission": {}
        }

        for result in all_results:
            # Count by status
            status_value = result.status.value
            if status_value in summary["by_status"]:
                summary["by_status"][status_value] += 1

            # Count by mission
            if result.missionId:
                mission_key = f"{result.managerId}:{result.userId}:{result.missionId}"
                if mission_key not in summary["by_mission"]:
                    summary["by_mission"][mission_key] = 0
                summary["by_mission"][mission_key] += 1

        return summary

    async def delete_health_check_result(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str,
        health_check_id: str
    ) -> bool:
        """
        Delete a cached health check result.

        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID
            health_check_id: Health check ID

        Returns:
            True if deleted, False if not found
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")

        key = f"{self.KEY_PREFIX}:{manager_id}:{user_id}:{mission_id}:{health_check_id}"
        deleted = await self.redis_client.delete(key)

        if deleted:
            logger.debug(f"Deleted health check result: {key}")

        return bool(deleted)

    async def delete_all_health_checks_for_mission(
        self,
        manager_id: str,
        user_id: str,
        mission_id: str
    ) -> int:
        """
        Delete all health check results for a specific mission.

        Args:
            manager_id: Manager ID
            user_id: User ID
            mission_id: Mission ID

        Returns:
            Number of items deleted
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")

        pattern = f"{self.KEY_PREFIX}:{manager_id}:{user_id}:{mission_id}:*"
        keys = await self.redis_client.keys(pattern)
        count = len(keys)

        if count > 0:
            await self.redis_client.delete(*keys)
            logger.info(
                f"Deleted {count} health check results for mission {manager_id}:{user_id}:{mission_id}")

        return count

    async def clear_all_health_checks(self) -> int:
        """
        Clear all health check results from cache.

        Returns:
            Number of items cleared
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")

        keys = await self.redis_client.keys(f"{self.KEY_PREFIX}:*")
        count = len(keys)

        if count > 0:
            await self.redis_client.delete(*keys)
            logger.warning(f"Cleared {count} health check results from cache")

        return count
