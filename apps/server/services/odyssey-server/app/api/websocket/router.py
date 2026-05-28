"""
WebSocket API routes for Odyssey Server.
Handles real-time sensor data streaming.
"""

import asyncio
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))

from shared.utils import setup_logging
from app.api.websocket.manager import get_websocket_manager
from app.core.config import settings
from app.utils.performance import get_performance_tracker


router = APIRouter(tags=["WebSocket"])
logger = setup_logging("websocket-api")


@router.websocket("/stream")
async def websocket_sensor_stream(websocket: WebSocket):
    """
    WebSocket endpoint for real-time sensor data streaming.
    Clients connect here to receive live sensor data.
    """
    websocket_manager = get_websocket_manager()
    performance_tracker = get_performance_tracker()
    
    connected = await websocket_manager.connect(
        websocket,
        max_connections=settings.max_websocket_connections,
    )
    if not connected:
        return
    
    try:
        while True:
            # Wait for messages from client (PONG responses)
            try:
                message_text = await asyncio.wait_for(
                    websocket.receive_text(), 
                    timeout=1.0
                )
                
                # Handle PONG responses for latency monitoring
                await websocket_manager.handle_pong_response(
                    message_text, 
                    performance_tracker
                )
                    
            except asyncio.TimeoutError:
                # No message received, continue
                pass
                
    except WebSocketDisconnect:
        logger.info("WebSocket client disconnected")
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
    finally:
        websocket_manager.disconnect(websocket)
