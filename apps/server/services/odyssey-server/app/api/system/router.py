"""
System API routes for Odyssey Server.
Handles health checks and system information endpoints.
"""

from app.core.dependencies import get_redis_manager
from app.core.config import settings
from shared.utils import utc_now_iso
from shared.models import SystemInfo, SystemStatusResponse, SystemHealthStatus, MissionInfo
import json
from typing import List
from fastapi import APIRouter

import sys
import os
sys.path.append(os.path.join(
    os.path.dirname(__file__), '..', '..', '..', '..'))


router = APIRouter(tags=["System"])


@router.get("/system/health")
async def health_check():
    """Health check endpoint for container orchestration."""
    return {"status": "healthy", "timestamp": utc_now_iso()}


@router.get("/system/status", response_model=SystemStatusResponse)
async def system_status():
    """
    Get comprehensive system status including health and active missions.
    Returns server ID, health status, and list of all active missions.
    """
    # Get Redis manager
    redis_manager = get_redis_manager()
    redis_client = redis_manager.redis_client

    # Get server ID from configuration
    server_id = settings.server_id

    # Get health status from Redis
    health_status = await get_health_status(redis_client)

    # Get active missions from Redis
    missions = await get_active_missions(redis_client)

    # Build and return response
    return SystemStatusResponse(
        id=server_id,
        health=health_status,
        missions=missions
    )


async def get_health_status(redis_client) -> SystemHealthStatus:
    """
    Get health status from Redis.
    Returns cached health status or default unhealthy status if not found.
    """
    try:
        # Get health status from Redis
        health_json = await redis_client.get("system:health:status")

        if health_json:
            # Parse JSON and create SystemHealthStatus object
            health_data = json.loads(health_json)
            return SystemHealthStatus(**health_data)
        else:
            # No health status in Redis, return default unhealthy status
            return SystemHealthStatus(
                status="unhealthy",
                messages=[
                    "Health status not available - monitor may not be running"],
                lastChecked=utc_now_iso()
            )

    except Exception as e:
        # Error reading health status, return unhealthy
        return SystemHealthStatus(
            status="unhealthy",
            messages=[f"Error reading health status: {str(e)}"],
            lastChecked=utc_now_iso()
        )


async def get_active_missions(redis_client) -> List[MissionInfo]:
    """
    Get all active missions from Redis.
    Queries all keys matching 'active_mission:*' pattern.
    """
    missions = []

    try:
        # Get all active mission keys
        pattern = "active_mission:*"
        keys = await redis_client.keys(pattern)

        for key in keys:
            try:
                # Parse manager_id and user_id from key
                # Key format: active_mission:manager_id:user_id
                key_parts = key.replace("active_mission:", "").split(":")
                if len(key_parts) != 2:
                    continue

                manager_id, user_id = key_parts

                # Get mission data
                mission_json = await redis_client.get(key)
                if not mission_json:
                    continue

                mission_data = json.loads(mission_json)
                mission_id = mission_data.get("missionId")

                if mission_id:
                    missions.append(MissionInfo(
                        user=user_id,
                        manager=manager_id,
                        mission=mission_id
                    ))

            except Exception as e:
                # Log error but continue processing other missions
                continue

    except Exception as e:
        # Error querying missions, return empty list
        pass

    return missions
