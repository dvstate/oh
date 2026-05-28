"""
Sensor data API routes for Odyssey Server.
Handles high-performance sensor data ingestion via HTTP and WebSocket.
"""

import asyncio
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks, WebSocket, WebSocketDisconnect

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))

from shared.models import SensorData, PublisherAuthMessage, PublisherAuthResult, PublisherAckMessage
from shared.utils import setup_logging
from app.core.dependencies import require_publisher_auth
from app.core.dependencies import get_publisher_manager
from app.services.sensor_service import get_sensor_service
from app.core.config import settings


router = APIRouter(tags=["Sensors"])
logger = setup_logging("sensors-api")


@router.post("/sensors")
async def ingest_sensor_data(
    sensor_data: SensorData,
    background_tasks: BackgroundTasks,
    publisher_id: Optional[str] = Depends(require_publisher_auth)
):
    """
    High-performance sensor data ingestion endpoint.
    Must handle thousands of requests per second with sub-millisecond latency.
    
    Supports publisher JWT authentication when PUBLISHER_SECURITY_ENABLED=true.
    When publisher security is disabled, publisher_id will be None.
    """
    sensor_service = get_sensor_service()
    
    try:
        # Process sensor data with the service
        result = await sensor_service.process_sensor_data(
            sensor_data=sensor_data,
            publisher_id=publisher_id
        )
        
        return result
        
    except Exception as e:
        logger.error(f"Error processing sensor data: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Internal server error"
        )


@router.websocket("/sensors/ws")
async def websocket_sensor_ingest(websocket: WebSocket):
    """
    WebSocket endpoint for persistent sensor data publishing.
    Provides higher throughput than HTTP POST by maintaining a persistent connection.
    
    Protocol:
    1. Client connects
    2. If authentication enabled:
       - Client sends: {"type": "AUTH", "publisher_id": "...", "sensor_id": "...", "token": "..."}
       - Server responds: {"type": "AUTH_RESULT", "success": true/false, "publisher_id": "...", "message": "..."}
    3. If authentication disabled:
       - Server immediately sends: {"type": "AUTH_RESULT", "success": true, "publisher_id": null, "message": "Authentication not required"}
    4. Client sends: {"type": "SENSOR_DATA", "data": {...SensorData...}}
    5. Server responds: {"type": "ACK", "status": "accepted", ...} (unless fire-and-forget mode)
    
    The connection remains open for multiple sensor data messages.
    Each sensor_id is validated against the publisher's allowed sensors.
    """
    await websocket.accept()
    
    publisher_id = None
    publisher_config = None
    authenticated = not settings.publisher_security_enabled
    
    sensor_service = get_sensor_service()
    publisher_manager = get_publisher_manager()
    
    try:
        # AUTHENTICATION PHASE
        if settings.publisher_security_enabled:
            # Wait for AUTH message with timeout
            try:
                auth_message = await asyncio.wait_for(
                    websocket.receive_json(),
                    timeout=settings.publisher_ws_auth_timeout_seconds
                )
            except asyncio.TimeoutError:
                logger.warning("WebSocket publisher auth timeout - no AUTH message received")
                await websocket.send_json(
                    PublisherAuthResult(
                        success=False,
                        message="Authentication timeout - expected AUTH message"
                    ).model_dump()
                )
                await websocket.close(code=1008)  # Policy violation
                return
            
            # Validate message type
            if auth_message.get("type") != "AUTH":
                logger.warning(f"WebSocket expected AUTH message, got: {auth_message.get('type')}")
                await websocket.send_json(
                    PublisherAuthResult(
                        success=False,
                        message=f"Expected AUTH message, got: {auth_message.get('type')}"
                    ).model_dump()
                )
                await websocket.close(code=1008)
                return
            
            # Extract auth data
            msg_publisher_id = auth_message.get("publisher_id")
            msg_sensor_id = auth_message.get("sensor_id")
            msg_token = auth_message.get("token")
            
            # Validate required fields
            if not all([msg_publisher_id, msg_sensor_id, msg_token]):
                logger.warning("WebSocket AUTH message missing required fields")
                await websocket.send_json(
                    PublisherAuthResult(
                        success=False,
                        message="AUTH message missing required fields: publisher_id, sensor_id, token"
                    ).model_dump()
                )
                await websocket.close(code=1008)
                return
            
            # Verify JWT using PublisherManager
            jwt_payload = await publisher_manager.verify_jwt_token(
                msg_token, msg_publisher_id, msg_sensor_id
            )
            
            if jwt_payload:
                publisher_id = msg_publisher_id
                publisher_config = await publisher_manager.get_publisher_config(publisher_id)
                authenticated = True
                
                logger.info(f"WebSocket publisher authenticated: {publisher_id}")
                await websocket.send_json(
                    PublisherAuthResult(
                        success=True,
                        publisher_id=publisher_id,
                        message="Authentication successful"
                    ).model_dump()
                )
            else:
                logger.warning(f"WebSocket publisher authentication failed: {msg_publisher_id}")
                await websocket.send_json(
                    PublisherAuthResult(
                        success=False,
                        message="Authentication failed - invalid JWT token"
                    ).model_dump()
                )
                await websocket.close(code=1008)
                return
        else:
            # Auth disabled - send immediate success
            logger.debug("WebSocket publisher connected (auth disabled)")
            await websocket.send_json(
                PublisherAuthResult(
                    success=True,
                    publisher_id=None,
                    message="Authentication not required"
                ).model_dump()
            )
        
        # DATA INGESTION PHASE
        while True:
            message = await websocket.receive_json()
            
            msg_type = message.get("type")
            
            # Handle late AUTH messages gracefully (client may have sent before receiving AUTH_RESULT)
            if msg_type == "AUTH":
                # Already authenticated or auth not required - just acknowledge
                if authenticated:
                    logger.debug(f"Received late AUTH message from already-authenticated publisher: {publisher_id}")
                    await websocket.send_json(
                        PublisherAuthResult(
                            success=True,
                            publisher_id=publisher_id,
                            message="Already authenticated" if settings.publisher_security_enabled else "Authentication not required"
                        ).model_dump()
                    )
                continue
            
            elif msg_type == "SENSOR_DATA":
                data = message.get("data", {})
                sensor_id = data.get("SensorId")
                
                # Validate sensor_id is allowed for this publisher (if auth enabled)
                if settings.publisher_security_enabled and publisher_config:
                    if sensor_id not in publisher_config.sensorIds:
                        logger.warning(f"Sensor {sensor_id} not allowed for publisher {publisher_id}")
                        if not settings.publisher_ws_fire_and_forget:
                            await websocket.send_json(
                                PublisherAckMessage(
                                    status="error",
                                    error=f"Sensor {sensor_id} not allowed for publisher {publisher_id}"
                                ).model_dump()
                            )
                        continue
                
                # Parse and process sensor data
                try:
                    sensor_data = SensorData.model_validate(data)
                    result = await sensor_service.process_sensor_data(
                        sensor_data=sensor_data,
                        publisher_id=publisher_id
                    )
                    
                    # Send ACK unless fire-and-forget mode
                    if not settings.publisher_ws_fire_and_forget:
                        await websocket.send_json(
                            PublisherAckMessage(
                                status="accepted",
                                processing_time_ms=result.get("processing_time_ms"),
                                network_latency_ms=result.get("network_latency_ms")
                            ).model_dump()
                        )
                        
                except Exception as e:
                    logger.error(f"Error processing WebSocket sensor data: {e}")
                    if not settings.publisher_ws_fire_and_forget:
                        await websocket.send_json(
                            PublisherAckMessage(
                                status="error",
                                error=str(e)
                            ).model_dump()
                        )
            else:
                # Unknown message type - log and ignore
                logger.warning(f"WebSocket received unknown message type: {msg_type}")
    
    except WebSocketDisconnect:
        logger.info(f"Publisher WebSocket disconnected: {publisher_id or 'unauthenticated'}")
    except Exception as e:
        logger.error(f"Publisher WebSocket error: {e}")
    finally:
        logger.debug(f"Publisher WebSocket connection closed: {publisher_id or 'unauthenticated'}")
