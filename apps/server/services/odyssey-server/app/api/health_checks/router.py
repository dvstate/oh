"""
Health Checks Router for FastAPI endpoints.
Provides endpoints for retrieving computed health check scores.
"""

from .service import HealthChecksService
from app.core.dependencies import get_redis_manager
from shared.utils.logging_utils import setup_logging
from shared.models import MissionHealthChecksResponse
from shared.core.redis_manager import RedisManager
from typing import List
from fastapi import APIRouter, HTTPException, status

import sys
import os
sys.path.append(os.path.join(
    os.path.dirname(__file__), '..', '..', '..', '..'))


# Create router
router = APIRouter(prefix="/health-checks", tags=["Health Checks"])
logger = setup_logging("health-checks-router")

# Service instance (will be initialized lazily)
_service = None


def get_service() -> HealthChecksService:
    """Get or create service instance"""
    global _service
    if _service is None:
        redis_manager = get_redis_manager()
        _service = HealthChecksService(redis_manager)
    return _service


@router.get(
    "",
    response_model=List[MissionHealthChecksResponse],
    summary="Get All Health Check Scores",
    description="Retrieve all computed health check scores grouped by mission with detailed rule results"
)
async def get_all_health_checks() -> List[MissionHealthChecksResponse]:
    """
    Get all health check scores from Redis, grouped by mission.
    Includes detailed ruleResults for frontend drill-down capability.

    Returns:
        List of MissionHealthChecksResponse objects, each containing:
        - managerId: Manager ID
        - userId: User ID
        - missionId: Mission ID
        - healthChecks: Array of health check results with rule details
        - timestamp: Response timestamp
    """
    try:
        service = get_service()
        logger.debug("GET /health-checks - retrieving all health checks")
        return await service.get_all_health_checks()

    except Exception as e:
        logger.error(f"Failed to get all health checks: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve health checks: {str(e)}"
        )


@router.get(
    "/mission/{manager_id}/{user_id}",
    response_model=MissionHealthChecksResponse,
    summary="Get Health Checks for Active Mission",
    description="Retrieve health check scores with detailed rule results for the active mission"
)
async def get_health_checks_for_mission(
    manager_id: str,
    user_id: str
) -> MissionHealthChecksResponse:
    """
    Get health check scores for the active mission of a specific manager:user.
    Includes detailed ruleResults with sensor values for frontend drill-down.

    Args:
        manager_id: Manager identifier
        user_id: User identifier

    Returns:
        MissionHealthChecksResponse object containing:
        - managerId: Manager ID
        - userId: User ID
        - missionId: Mission ID of the active mission
        - healthChecks: Array of health check results including:
          - status: HEALTHY/DEGRADED/WARNING/CRITICAL/UNKNOWN
          - ruleResults: Detailed evaluation results with actual sensor values
        - timestamp: Response timestamp

    Raises:
        404: No active mission found for the specified manager:user
        500: Internal server error
    """
    try:
        service = get_service()
        logger.debug(f"GET /health-checks/mission/{manager_id}/{user_id}")

        result = await service.get_health_checks_for_mission(manager_id, user_id)

        if result is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"No active mission found for manager '{manager_id}' and user '{user_id}'"
            )

        return result

    except HTTPException:
        # Re-raise HTTP exceptions as-is
        raise
    except Exception as e:
        logger.error(
            f"Failed to get health checks for mission {manager_id}:{user_id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve health checks: {str(e)}"
        )
