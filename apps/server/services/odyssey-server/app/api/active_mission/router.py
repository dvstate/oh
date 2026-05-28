"""
Active Mission Router for FastAPI endpoints.
Defines HTTP routes and integrates with authentication middleware.
"""

from typing import Tuple
from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))

from shared.core.redis_manager import RedisManager
from shared.models import ActiveMissionResponse
from shared.utils.logging_utils import setup_logging
from app.core.dependencies import get_redis_manager
from app.core.dependencies import extract_manager_user_ids
from .controller import ActiveMissionController


# Create router
router = APIRouter(prefix="/active-mission", tags=["Active Mission"])
logger = setup_logging("active-mission-router")

# Controller instance (will be initialized lazily)
_controller = None


def get_controller() -> ActiveMissionController:
    """Get or create controller instance"""
    global _controller
    if _controller is None:
        redis_manager = get_redis_manager()
        _controller = ActiveMissionController(redis_manager)
    return _controller


@router.get(
    "/",
    response_model=ActiveMissionResponse,
    summary="Get Active Mission",
    description="Retrieve the current active mission for the authenticated user"
)
async def get_active_mission(
    manager_user_ids: Tuple[str, str] = Depends(extract_manager_user_ids)
) -> ActiveMissionResponse:
    """
    Get active mission status for the authenticated user.
    
    Returns:
        ActiveMissionResponse with current active mission or null if none active
    """
    manager_id, user_id = manager_user_ids
    controller = get_controller()
    
    logger.debug(f"GET /active-mission for {manager_id}:{user_id}")
    return await controller.get_active_mission(manager_id, user_id)


@router.post(
    "/",
    response_model=ActiveMissionResponse,
    summary="Set Active Mission",
    description="Activate a mission for the authenticated user"
)
async def set_active_mission(
    request: Request,
    manager_user_ids: Tuple[str, str] = Depends(extract_manager_user_ids)
) -> ActiveMissionResponse:
    """
    Activate a mission for the authenticated user.
    
    Request Body:
        {
            "serverMission": {
                "id": "mission-identifier",
                "name": "Mission Name",
                "description": "Mission Description",
                "updated_at": "2025-10-23T01:15:41.605Z",
                "healthChecks": [...],
                "publishers": [...]
            }
        }
    
    Returns:
        ActiveMissionResponse with activated mission details
        
    Raises:
        400: Invalid request body or mission data
        409: User already has an active mission
        500: Internal server error
    """
    manager_id, user_id = manager_user_ids
    controller = get_controller()
    
    # Get request body as dict for flexible validation
    request_data = await request.json()
    
    mission_id = request_data.get('serverMission', {}).get('id', 'unknown') if 'serverMission' in request_data else 'unknown'
    logger.info(f"POST /active-mission for {manager_id}:{user_id} - mission: {mission_id}")
    return await controller.set_active_mission(manager_id, user_id, request_data)


@router.delete(
    "/",
    response_model=ActiveMissionResponse,
    summary="Clear Active Mission",
    description="Deactivate the current active mission for the authenticated user"
)
async def clear_active_mission(
    manager_user_ids: Tuple[str, str] = Depends(extract_manager_user_ids)
) -> ActiveMissionResponse:
    """
    Deactivate the current active mission for the authenticated user.
    
    Returns:
        ActiveMissionResponse with deactivation confirmation
        
    Raises:
        404: No active mission to deactivate
        500: Internal server error
    """
    manager_id, user_id = manager_user_ids
    controller = get_controller()
    
    logger.info(f"DELETE /active-mission for {manager_id}:{user_id}")
    return await controller.clear_active_mission(manager_id, user_id)


# Health check endpoint for the active mission service
@router.get(
    "/health",
    summary="Active Mission Service Health",
    description="Health check endpoint for the active mission service"
)
async def health_check():
    """
    Health check endpoint for the active mission service.
    
    Returns:
        Simple health status
    """
    return {"status": "healthy", "service": "active-mission"}
