"""
Alerts Router for FastAPI endpoints.
Provides API endpoints for managing alerts and acknowledgments.
"""

import asyncio
import json
from typing import Tuple, Optional
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status, Query, WebSocket, WebSocketDisconnect

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))

from shared.core.redis_manager import RedisManager
from shared.models import (
    AlertsResponse,
    AcknowledgeAlertResponse,
    AlertHistoryResponse,
    ActiveAlertWithAck,
    AlertSeverity,
    ManagerJWTPayload,
)
from shared.utils.logging_utils import setup_logging
from app.core.dependencies import get_redis_manager, get_manager_manager, get_jwt_validator
from app.core.dependencies import extract_manager_user_ids
from .service import AlertsService
from .websocket_manager import get_alert_websocket_manager


# Create router
router = APIRouter(prefix="/alerts", tags=["Alerts"])
logger = setup_logging("alerts-router")

# Service instance (will be initialized lazily)
_service = None


def get_service() -> AlertsService:
    """Get or create service instance"""
    global _service
    if _service is None:
        redis_manager = get_redis_manager()
        _service = AlertsService(redis_manager)
    return _service


@router.get(
    "",
    response_model=AlertsResponse,
    summary="Get Active Alerts",
    description="Retrieve all active alerts for the authenticated user's active mission"
)
async def get_active_alerts(
    manager_user_ids: Tuple[str, str] = Depends(extract_manager_user_ids)
) -> AlertsResponse:
    """
    Get active alerts for the authenticated user's active mission.
    
    Returns:
        AlertsResponse containing:
        - alerts: List of active alerts with acknowledgment status
        - total_count: Total number of active alerts
        - unacknowledged_count: Number of unacknowledged alerts
        
    Alerts are sorted by severity (Emergency > Critical > Warning > Info),
    then by triggered time.
    """
    manager_id, user_id = manager_user_ids
    service = get_service()
    
    logger.debug(f"GET /alerts for {manager_id}:{user_id}")
    
    try:
        return await service.get_active_alerts(manager_id, user_id)
    except Exception as e:
        logger.error(f"Failed to get active alerts: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve alerts: {str(e)}"
        )


@router.get(
    "/{alert_id}",
    response_model=ActiveAlertWithAck,
    summary="Get Alert by ID",
    description="Retrieve a specific alert by its ID"
)
async def get_alert_by_id(
    alert_id: str,
    manager_user_ids: Tuple[str, str] = Depends(extract_manager_user_ids)
) -> ActiveAlertWithAck:
    """
    Get a specific alert by ID.
    
    Args:
        alert_id: The alert identifier
        
    Returns:
        ActiveAlertWithAck containing the alert and acknowledgment status
        
    Raises:
        404: Alert not found or not active
    """
    manager_id, user_id = manager_user_ids
    service = get_service()
    
    logger.debug(f"GET /alerts/{alert_id} for {manager_id}:{user_id}")
    
    try:
        alert = await service.get_alert_by_id(manager_id, user_id, alert_id)
        
        if not alert:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Alert '{alert_id}' not found or not active"
            )
        
        return alert
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to get alert {alert_id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve alert: {str(e)}"
        )


@router.post(
    "/{alert_id}/acknowledge",
    response_model=AcknowledgeAlertResponse,
    summary="Acknowledge Alert",
    description="Acknowledge an active alert"
)
async def acknowledge_alert(
    alert_id: str,
    manager_user_ids: Tuple[str, str] = Depends(extract_manager_user_ids)
) -> AcknowledgeAlertResponse:
    """
    Acknowledge an active alert.
    
    Args:
        alert_id: The alert identifier to acknowledge
        
    Returns:
        AcknowledgeAlertResponse with acknowledgment details
        
    Raises:
        404: Alert not found or not active
        409: Alert already acknowledged
        500: Internal server error
    """
    manager_id, user_id = manager_user_ids
    service = get_service()
    
    logger.info(f"POST /alerts/{alert_id}/acknowledge for {manager_id}:{user_id}")
    
    try:
        success, response, error = await service.acknowledge_alert(
            manager_id, user_id, alert_id
        )
        
        if not success:
            if "not found" in error.lower():
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=error
                )
            elif "no active mission" in error.lower():
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=error
                )
            else:
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail=error
                )
        
        return response
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to acknowledge alert {alert_id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to acknowledge alert: {str(e)}"
        )


@router.delete(
    "/{alert_id}/acknowledge",
    summary="Remove Alert Acknowledgment",
    description="Remove acknowledgment from an active alert"
)
async def remove_acknowledgment(
    alert_id: str,
    manager_user_ids: Tuple[str, str] = Depends(extract_manager_user_ids)
):
    """
    Remove acknowledgment from an active alert.
    
    Args:
        alert_id: The alert identifier to unacknowledge
        
    Returns:
        Success message
        
    Raises:
        404: Alert not found, not active, or not acknowledged
        500: Internal server error
    """
    manager_id, user_id = manager_user_ids
    service = get_service()
    
    logger.info(f"DELETE /alerts/{alert_id}/acknowledge for {manager_id}:{user_id}")
    
    try:
        success, error = await service.remove_acknowledgment(
            manager_id, user_id, alert_id
        )
        
        if not success:
            if "not found" in error.lower() or "not acknowledged" in error.lower():
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=error
                )
            elif "no active mission" in error.lower():
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=error
                )
            else:
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail=error
                )
        
        return {"success": True, "alert_id": alert_id, "message": "Acknowledgment removed"}
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to remove acknowledgment for alert {alert_id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to remove acknowledgment: {str(e)}"
        )


@router.get(
    "/history",
    response_model=AlertHistoryResponse,
    summary="Get Alert History",
    description="Query historical alert events from InfluxDB"
)
async def get_alert_history(
    manager_user_ids: Tuple[str, str] = Depends(extract_manager_user_ids),
    start_time: Optional[datetime] = Query(
        None,
        description="Start of time range (ISO 8601 format)"
    ),
    end_time: Optional[datetime] = Query(
        None,
        description="End of time range (ISO 8601 format)"
    ),
    severity: Optional[AlertSeverity] = Query(
        None,
        description="Filter by severity level"
    ),
    system: Optional[str] = Query(
        None,
        description="Filter by system name"
    ),
    limit: int = Query(
        100,
        ge=1,
        le=1000,
        description="Maximum number of results to return"
    )
) -> AlertHistoryResponse:
    """
    Query historical alert events from InfluxDB.
    
    Query Parameters:
        start_time: Start of time range (optional, ISO 8601)
        end_time: End of time range (optional, ISO 8601)
        severity: Filter by severity level (optional)
        system: Filter by system name (optional)
        limit: Maximum results (1-1000, default 100)
        
    Returns:
        AlertHistoryResponse containing historical alert events
        
    Note:
        This endpoint requires InfluxDB to be configured.
        Currently returns empty results as a placeholder.
    """
    manager_id, user_id = manager_user_ids
    service = get_service()
    
    logger.debug(
        f"GET /alerts/history for {manager_id}:{user_id} "
        f"(start={start_time}, end={end_time}, severity={severity}, "
        f"system={system}, limit={limit})"
    )
    
    try:
        return await service.get_alert_history(
            manager_id=manager_id,
            user_id=user_id,
            start_time=start_time,
            end_time=end_time,
            severity=severity,
            system=system,
            limit=limit
        )
    except Exception as e:
        logger.error(f"Failed to get alert history: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve alert history: {str(e)}"
        )


# Health check endpoint for the alerts service
@router.get(
    "/health",
    summary="Alerts Service Health",
    description="Health check endpoint for the alerts service"
)
async def health_check():
    """
    Health check endpoint for the alerts service.
    
    Returns:
        Simple health status
    """
    alert_ws_manager = get_alert_websocket_manager()
    return {
        "status": "healthy", 
        "service": "alerts",
        "websocket_connections": alert_ws_manager.get_connection_count()
    }


@router.websocket("/stream")
async def websocket_alert_stream(websocket: WebSocket):
    """
    WebSocket endpoint for real-time alert event streaming.
    
    Clients must authenticate by sending a JWT token as the first message:
    {
        "type": "AUTH",
        "token": "Bearer <jwt_token>"
    }
    
    After successful authentication, the client will receive:
    - CONNECTED message with manager_id and user_id
    - ALERT_EVENT messages when alerts are triggered/deactivated/updated
    - HEARTBEAT messages periodically
    
    Message Types Received:
    - CONNECTED: Initial connection confirmation
    - ALERT_EVENT: Alert state change events (ACTIVATED, DEACTIVATED, UPDATED)
    - HEARTBEAT: Periodic heartbeat for connection health
    - ERROR: Authentication or processing errors
    """
    alert_ws_manager = get_alert_websocket_manager()
    manager_id = None
    user_id = None
    authenticated = False
    
    try:
        # Accept the connection first to receive the auth message
        await websocket.accept()
        
        # Wait for authentication message
        try:
            auth_message = await asyncio.wait_for(
                websocket.receive_text(),
                timeout=30.0  # 30 second timeout for authentication
            )
            
            auth_data = json.loads(auth_message)
            
            if auth_data.get("type") != "AUTH":
                await websocket.send_text(json.dumps({
                    "type": "ERROR",
                    "error": "First message must be AUTH type",
                    "code": "AUTH_REQUIRED"
                }))
                await websocket.close(code=4001)
                return
            
            token = auth_data.get("token", "")
            if token.startswith("Bearer "):
                token = token[7:]
            
            if not token:
                await websocket.send_text(json.dumps({
                    "type": "ERROR",
                    "error": "Token is required",
                    "code": "TOKEN_MISSING"
                }))
                await websocket.close(code=4001)
                return
            
            # Verify the JWT token
            jwt_validator = get_jwt_validator()
            manager_manager = get_manager_manager()
            
            jwt_payload = await jwt_validator.verify_manager_jwt(token, manager_manager)
            
            if not jwt_payload:
                await websocket.send_text(json.dumps({
                    "type": "ERROR",
                    "error": "Invalid or expired token",
                    "code": "TOKEN_INVALID"
                }))
                await websocket.close(code=4001)
                return
            
            # Extract manager_id and user_id
            manager_id = jwt_payload.iss
            user_id = jwt_payload.sub
            authenticated = True
            
            logger.info(f"Alert WebSocket authenticated: {manager_id}:{user_id}")
            
        except asyncio.TimeoutError:
            await websocket.send_text(json.dumps({
                "type": "ERROR",
                "error": "Authentication timeout",
                "code": "AUTH_TIMEOUT"
            }))
            await websocket.close(code=4001)
            return
        except json.JSONDecodeError:
            await websocket.send_text(json.dumps({
                "type": "ERROR",
                "error": "Invalid JSON in auth message",
                "code": "INVALID_JSON"
            }))
            await websocket.close(code=4001)
            return
        except Exception as e:
            logger.error(f"Alert WebSocket auth error: {e}")
            await websocket.send_text(json.dumps({
                "type": "ERROR",
                "error": "Authentication failed",
                "code": "AUTH_FAILED"
            }))
            await websocket.close(code=4001)
            return
        
        # Register the authenticated connection
        # Note: We need to close the already accepted connection and reconnect
        # through the manager. Actually, let's just register it directly.
        user_key = f"{manager_id}:{user_id}"
        
        if user_key not in alert_ws_manager.connections:
            alert_ws_manager.connections[user_key] = set()
        
        alert_ws_manager.connections[user_key].add(websocket)
        
        # Send welcome message
        await websocket.send_text(json.dumps({
            "type": "CONNECTED",
            "message": "Connected to alert stream",
            "manager_id": manager_id,
            "user_id": user_id
        }))
        
        logger.info(
            f"Alert WebSocket connected for {manager_id}:{user_id}. "
            f"Total connections: {alert_ws_manager.get_connection_count()}"
        )
        
        # Keep connection alive and handle incoming messages
        while True:
            try:
                # Wait for messages from client (heartbeat responses, etc.)
                message_text = await asyncio.wait_for(
                    websocket.receive_text(),
                    timeout=60.0  # Check every 60 seconds
                )
                
                # Handle any client messages (like PONG responses)
                try:
                    message_data = json.loads(message_text)
                    msg_type = message_data.get("type")
                    
                    if msg_type == "PING":
                        # Respond with PONG
                        await websocket.send_text(json.dumps({
                            "type": "PONG",
                            "timestamp": datetime.utcnow().isoformat() + "Z"
                        }))
                    elif msg_type == "PONG":
                        # Client responded to our heartbeat
                        logger.debug(f"Received PONG from {manager_id}:{user_id}")
                        
                except json.JSONDecodeError:
                    pass  # Ignore invalid JSON
                    
            except asyncio.TimeoutError:
                # Send heartbeat to check if connection is still alive
                try:
                    await websocket.send_text(json.dumps({
                        "type": "HEARTBEAT",
                        "timestamp": datetime.utcnow().isoformat() + "Z"
                    }))
                except Exception:
                    # Connection is dead
                    break
                    
    except WebSocketDisconnect:
        logger.info(f"Alert WebSocket disconnected for {manager_id}:{user_id}")
    except Exception as e:
        logger.error(f"Alert WebSocket error for {manager_id}:{user_id}: {e}")
    finally:
        # Clean up connection
        if authenticated and manager_id and user_id:
            alert_ws_manager.disconnect(websocket, manager_id, user_id)
