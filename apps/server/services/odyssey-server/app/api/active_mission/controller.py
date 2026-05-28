"""
Active Mission Controller for HTTP request handling.
Handles API requests, validation, and response formatting.
"""

from typing import Tuple
from fastapi import HTTPException, status
from pydantic import ValidationError

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))

from shared.core.redis_manager import RedisManager
from shared.models import SetActiveMissionRequest, ActiveMissionResponse, ServerMission, PublisherConfig
from shared.utils.logging_utils import setup_logging
from .service import (
    ActiveMissionService, 
    MissionAlreadyActiveError, 
    NoActiveMissionError, 
    MissionNotFoundError
)


class ActiveMissionController:
    """
    Controller for Active Mission API endpoints.
    Handles HTTP request/response processing and error handling.
    """
    
    def __init__(self, redis_manager: RedisManager):
        self.service = ActiveMissionService(redis_manager)
        self.logger = setup_logging("active-mission-controller")
    
    async def get_active_mission(self, manager_id: str, user_id: str) -> ActiveMissionResponse:
        """
        Handle GET /api/active-mission request.
        Returns current active mission status.
        """
        try:
            active_mission = await self.service.get_active_mission(manager_id, user_id)
            
            if active_mission:
                return ActiveMissionResponse(
                    success=True,
                    activeMission=active_mission,
                    message="Active mission retrieved successfully"
                )
            else:
                return ActiveMissionResponse(
                    success=True,
                    activeMission=None,
                    message="No active mission found"
                )
                
        except Exception as e:
            self.logger.error(f"Failed to get active mission for {manager_id}:{user_id}: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail={
                    "success": False,
                    "message": "Failed to retrieve active mission",
                    "error": {
                        "code": "INTERNAL_SERVER_ERROR",
                        "message": "Failed to retrieve active mission"
                    }
                }
            )
    
    async def set_active_mission(
        self, 
        manager_id: str, 
        user_id: str, 
        request_data: dict
    ) -> ActiveMissionResponse:
        """
        Handle POST /api/active-mission request.
        Activates a mission with validation and constraint enforcement.
        """
        try:
            # Validate request body
            try:
                request = SetActiveMissionRequest.model_validate(request_data)
            except ValidationError as e:
                # Extract detailed validation error information
                validation_errors = []
                for error in e.errors():
                    field_path = '.'.join(str(loc) for loc in error['loc']) if error['loc'] else 'root'
                    error_msg = error['msg']
                    error_type = error['type']
                    
                    validation_errors.append({
                        "field": field_path,
                        "message": error_msg,
                        "type": error_type,
                        "input": error.get('input', 'not provided')
                    })
                
                # Create user-friendly message
                if validation_errors:
                    first_error = validation_errors[0]
                    if first_error['field'] == 'serverMission':
                        user_message = f"Field 'serverMission' is required in request body"
                    elif first_error['field'].startswith('serverMission.'):
                        # Extract the nested field name for better error messages
                        nested_field = first_error['field'].replace('serverMission.', '')
                        user_message = f"Mission field '{nested_field}' {first_error['message']}"
                    else:
                        user_message = f"Field '{first_error['field']}' {first_error['message']}"
                else:
                    user_message = "Invalid request body"
                
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "success": False,
                        "message": f"Validation error: {user_message}",
                        "error": {
                            "code": "INVALID_REQUEST_BODY",
                            "message": user_message,
                            "validationErrors": validation_errors
                        }
                    }
                )
            
            # Extract mission data from validated request
            mission = request.serverMission
            mission_id = mission.id
            
            # Activate the mission
            active_mission = await self.service.set_active_mission(
                manager_id, user_id, mission_id, mission
            )
            
            return ActiveMissionResponse(
                success=True,
                activeMission=active_mission,
                activatedAt=active_mission.activatedAt,
                message="Mission activated successfully"
            )
            
        except HTTPException:
            # Re-raise HTTP exceptions (validation errors)
            raise
        except MissionAlreadyActiveError as e:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "success": False,
                    "message": str(e),
                    "error": {
                        "code": "MISSION_ALREADY_ACTIVE",
                        "message": str(e),
                        "details": {
                            "currentMissionId": e.current_mission_id,
                            "activatedAt": e.activated_at
                        }
                    }
                }
            )
        except MissionNotFoundError as e:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={
                    "success": False,
                    "message": str(e),
                    "error": {
                        "code": "MISSION_NOT_FOUND",
                        "message": str(e)
                    }
                }
            )
        except Exception as e:
            self.logger.error(f"Failed to set active mission for {manager_id}:{user_id}: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail={
                    "success": False,
                    "message": "Failed to activate mission",
                    "error": {
                        "code": "INTERNAL_SERVER_ERROR",
                        "message": "Failed to activate mission"
                    }
                }
            )
    
    async def clear_active_mission(self, manager_id: str, user_id: str) -> ActiveMissionResponse:
        """
        Handle DELETE /api/active-mission request.
        Deactivates the current active mission.
        """
        try:
            deactivated_at = await self.service.clear_active_mission(manager_id, user_id)
            
            return ActiveMissionResponse(
                success=True,
                activeMission=None,
                deactivatedAt=deactivated_at,
                message="Mission deactivated successfully"
            )
            
        except NoActiveMissionError as e:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={
                    "success": False,
                    "message": str(e),
                    "error": {
                        "code": "NO_ACTIVE_MISSION",
                        "message": str(e)
                    }
                }
            )
        except Exception as e:
            self.logger.error(f"Failed to clear active mission for {manager_id}:{user_id}: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail={
                    "success": False,
                    "message": "Failed to deactivate mission",
                    "error": {
                        "code": "INTERNAL_SERVER_ERROR",
                        "message": "Failed to deactivate mission"
                    }
                }
            )
