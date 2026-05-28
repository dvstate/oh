"""
WebSocket connection manager for Odyssey Server.
Handles WebSocket connections, broadcasting, and ping/pong operations.
"""

import asyncio
import json
from typing import Set, Optional
from datetime import datetime
from fastapi import WebSocket

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))

from shared.models import (
    SensorData, PingMessage, SensorDataMessage
)
from shared.utils import utc_now, setup_logging


class WebSocketManager:
    """Manages WebSocket connections and broadcasting."""
    
    def __init__(self):
        self.active_connections: Set[WebSocket] = set()
        self.logger = setup_logging("websocket-manager")
        self._ping_task: Optional[asyncio.Task] = None
    
    async def connect(
        self,
        websocket: WebSocket,
        max_connections: Optional[int] = None,
    ) -> bool:
        """Accept and register a new WebSocket connection."""
        if (
            max_connections is not None
            and len(self.active_connections) >= max_connections
        ):
            self.logger.warning(
                f"Rejecting WebSocket connection: max connections reached "
                f"({len(self.active_connections)}/{max_connections})"
            )
            await websocket.accept()
            await websocket.close(
                code=1008,
                reason="Maximum WebSocket connections reached",
            )
            return False

        await websocket.accept()
        self.active_connections.add(websocket)
        self.logger.info(f"New WebSocket connection. Total connections: {len(self.active_connections)}")
        return True
    
    def disconnect(self, websocket: WebSocket):
        """Remove a WebSocket connection from the active set."""
        self.active_connections.discard(websocket)
        self.logger.info(f"WebSocket connection removed. Total connections: {len(self.active_connections)}")
    
    async def broadcast_sensor_data(self, sensor_data: SensorData):
        """Broadcast sensor data to all connected WebSocket clients."""
        if not self.active_connections:
            return
        
        message = SensorDataMessage(data=sensor_data)
        message_json = message.model_dump_json()
        
        # Send to all connected clients
        disconnected_connections = set()
        
        for websocket in self.active_connections.copy():
            try:
                await websocket.send_text(message_json)
            except Exception as e:
                self.logger.warning(f"Failed to send data to WebSocket client: {e}")
                disconnected_connections.add(websocket)
        
        # Remove disconnected clients
        self.active_connections -= disconnected_connections
        
        if disconnected_connections:
            self.logger.info(f"Removed {len(disconnected_connections)} disconnected WebSocket clients")
    
    async def send_ping(self, websocket: WebSocket) -> bool:
        """
        Send a PING message to a specific WebSocket client.
        Returns True if successful, False if the connection is broken.
        """
        try:
            ping_message = PingMessage()
            await websocket.send_text(ping_message.model_dump_json())
            return True
        except Exception as e:
            self.logger.warning(f"Failed to send PING to WebSocket client: {e}")
            return False
    
    async def broadcast_ping(self):
        """Send PING messages to all connected WebSocket clients."""
        if not self.active_connections:
            return
        
        ping_message = PingMessage()
        ping_json = ping_message.model_dump_json()
        
        disconnected_connections = set()
        
        for websocket in self.active_connections.copy():
            try:
                await websocket.send_text(ping_json)
            except Exception as e:
                self.logger.warning(f"Failed to send PING to WebSocket client: {e}")
                disconnected_connections.add(websocket)
        
        # Remove disconnected clients
        self.active_connections -= disconnected_connections
        
        if disconnected_connections:
            self.logger.info(f"Removed {len(disconnected_connections)} disconnected WebSocket clients during ping")
    
    async def start_ping_task(self, interval_seconds: int = 30):
        """Start the background task for sending periodic PING messages."""
        if self._ping_task and not self._ping_task.done():
            self.logger.warning("Ping task is already running")
            return
        
        self._ping_task = asyncio.create_task(self._ping_loop(interval_seconds))
        self.logger.info(f"Started WebSocket ping task with {interval_seconds}s interval")
    
    async def stop_ping_task(self):
        """Stop the background ping task."""
        if self._ping_task and not self._ping_task.done():
            self._ping_task.cancel()
            try:
                await self._ping_task
            except asyncio.CancelledError:
                pass
            self.logger.info("Stopped WebSocket ping task")
    
    async def _ping_loop(self, interval_seconds: int):
        """Background task loop for sending periodic PING messages."""
        while True:
            try:
                await asyncio.sleep(interval_seconds)
                await self.broadcast_ping()
            except asyncio.CancelledError:
                break
            except Exception as e:
                self.logger.error(f"Error in WebSocket ping task: {e}")
    
    def get_connection_count(self) -> int:
        """Get the current number of active WebSocket connections."""
        return len(self.active_connections)
    
    async def handle_pong_response(self, message_text: str, performance_tracker):
        """
        Handle PONG response from a WebSocket client.
        Updates performance metrics for WebSocket latency.
        """
        try:
            message_data = json.loads(message_text)
            if message_data.get("type") == "PONG":
                ping_timestamp = datetime.fromisoformat(message_data.get("ping_timestamp"))
                latency_ms = (utc_now() - ping_timestamp).total_seconds() * 1000
                performance_tracker.record_websocket_latency(latency_ms)
                self.logger.debug(f"WebSocket latency: {latency_ms:.2f}ms")
                return latency_ms
        except (json.JSONDecodeError, ValueError) as e:
            self.logger.warning(f"Invalid PONG message format: {e}")
        return None


# Global instance for dependency injection
websocket_manager = WebSocketManager()


def get_websocket_manager() -> WebSocketManager:
    """Dependency to get the WebSocket manager instance."""
    return websocket_manager
