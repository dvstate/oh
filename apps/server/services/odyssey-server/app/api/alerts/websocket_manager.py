"""
Alert WebSocket Manager for Odyssey Server.
Handles real-time alert event streaming via WebSocket connections.
Subscribes to Redis Pub/Sub channel for alert events.
"""

import asyncio
import json
from typing import Set, Dict, Optional
from datetime import datetime
from fastapi import WebSocket

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))

from shared.models import AlertEvent, AlertEventType
from shared.utils import utc_now, setup_logging
from shared.services.alert_cache_service import AlertCacheService


class AlertWebSocketManager:
    """
    Manages WebSocket connections for alert event streaming.
    Subscribes to Redis Pub/Sub channel and forwards events to connected clients.
    """
    
    PUBSUB_CHANNEL = "alert_events"
    
    def __init__(self):
        self.logger = setup_logging("alert-websocket-manager")
        # Connections are grouped by manager_id:user_id for targeted broadcasting
        self.connections: Dict[str, Set[WebSocket]] = {}
        self._pubsub = None
        self._subscription_task: Optional[asyncio.Task] = None
        self._redis_client = None
        self._running = False
    
    def _get_user_key(self, manager_id: str, user_id: str) -> str:
        """Generate key for user-specific connections."""
        return f"{manager_id}:{user_id}"
    
    async def connect(
        self, 
        websocket: WebSocket, 
        manager_id: str, 
        user_id: str
    ) -> None:
        """
        Accept and register a new WebSocket connection for alert streaming.
        
        Args:
            websocket: The WebSocket connection
            manager_id: Manager ID from authentication
            user_id: User ID from authentication
        """
        await websocket.accept()
        
        user_key = self._get_user_key(manager_id, user_id)
        
        if user_key not in self.connections:
            self.connections[user_key] = set()
        
        self.connections[user_key].add(websocket)
        
        total_connections = sum(len(conns) for conns in self.connections.values())
        self.logger.info(
            f"New alert WebSocket connection for {user_key}. "
            f"Total connections: {total_connections}"
        )
        
        # Send welcome message
        await self._send_welcome_message(websocket, manager_id, user_id)
    
    def disconnect(
        self, 
        websocket: WebSocket, 
        manager_id: str, 
        user_id: str
    ) -> None:
        """
        Remove a WebSocket connection.
        
        Args:
            websocket: The WebSocket connection to remove
            manager_id: Manager ID
            user_id: User ID
        """
        user_key = self._get_user_key(manager_id, user_id)
        
        if user_key in self.connections:
            self.connections[user_key].discard(websocket)
            
            # Clean up empty connection sets
            if not self.connections[user_key]:
                del self.connections[user_key]
        
        total_connections = sum(len(conns) for conns in self.connections.values())
        self.logger.info(
            f"Alert WebSocket disconnected for {user_key}. "
            f"Total connections: {total_connections}"
        )
    
    async def _send_welcome_message(
        self, 
        websocket: WebSocket, 
        manager_id: str, 
        user_id: str
    ) -> None:
        """Send a welcome message to newly connected client."""
        try:
            welcome_msg = {
                "type": "CONNECTED",
                "timestamp": utc_now().isoformat(),
                "message": "Connected to alert stream",
                "manager_id": manager_id,
                "user_id": user_id
            }
            await websocket.send_text(json.dumps(welcome_msg))
        except Exception as e:
            self.logger.warning(f"Failed to send welcome message: {e}")
    
    async def start_pubsub_subscription(self, redis_client) -> None:
        """
        Start listening to Redis Pub/Sub channel for alert events.
        
        Args:
            redis_client: Async Redis client instance
        """
        if self._running:
            self.logger.warning("Pub/Sub subscription already running")
            return
        
        self._redis_client = redis_client
        self._running = True
        
        # Create pubsub connection
        self._pubsub = redis_client.pubsub()
        await self._pubsub.subscribe(self.PUBSUB_CHANNEL)
        
        # Start background task to process messages
        self._subscription_task = asyncio.create_task(self._pubsub_loop())
        
        self.logger.info(
            f"Started Redis Pub/Sub subscription for channel '{self.PUBSUB_CHANNEL}'"
        )
    
    async def stop_pubsub_subscription(self) -> None:
        """Stop listening to Redis Pub/Sub channel."""
        self._running = False
        
        if self._subscription_task and not self._subscription_task.done():
            self._subscription_task.cancel()
            try:
                await self._subscription_task
            except asyncio.CancelledError:
                pass
        
        if self._pubsub:
            await self._pubsub.unsubscribe(self.PUBSUB_CHANNEL)
            await self._pubsub.close()
            self._pubsub = None
        
        self.logger.info("Stopped Redis Pub/Sub subscription")
    
    async def _pubsub_loop(self) -> None:
        """Background task to process Pub/Sub messages."""
        self.logger.info("Starting Pub/Sub message processing loop")
        
        try:
            while self._running:
                try:
                    # Get message with timeout to allow for clean shutdown
                    message = await asyncio.wait_for(
                        self._pubsub.get_message(
                            ignore_subscribe_messages=True,
                            timeout=1.0
                        ),
                        timeout=2.0
                    )
                    
                    if message and message.get("type") == "message":
                        await self._process_pubsub_message(message)
                        
                except asyncio.TimeoutError:
                    # No message received, continue loop
                    continue
                except Exception as e:
                    self.logger.error(f"Error processing Pub/Sub message: {e}")
                    await asyncio.sleep(1)  # Brief pause on error
                    
        except asyncio.CancelledError:
            self.logger.info("Pub/Sub loop cancelled")
            raise
        except Exception as e:
            self.logger.error(f"Fatal error in Pub/Sub loop: {e}")
    
    async def _process_pubsub_message(self, message: dict) -> None:
        """
        Process a message received from Redis Pub/Sub.
        
        Args:
            message: Redis Pub/Sub message dict
        """
        try:
            # Parse the alert event
            data = message.get("data")
            if isinstance(data, bytes):
                data = data.decode("utf-8")
            
            event_data = json.loads(data)
            
            # Extract routing information from the alert
            alert_data = event_data.get("alert", {})
            manager_id = alert_data.get("manager_id")
            user_id = alert_data.get("user_id")
            
            if not manager_id or not user_id:
                self.logger.warning(
                    "Alert event missing manager_id or user_id, cannot route"
                )
                return
            
            # Create WebSocket message
            ws_message = {
                "type": "ALERT_EVENT",
                "timestamp": utc_now().isoformat(),
                "event": event_data
            }
            
            # Send to appropriate connections
            await self._broadcast_to_user(
                manager_id, user_id, json.dumps(ws_message)
            )
            
            event_type = event_data.get("event_type", "UNKNOWN")
            alert_id = alert_data.get("alert_id", "unknown")
            self.logger.debug(
                f"Forwarded {event_type} event for alert '{alert_id}' "
                f"to {manager_id}:{user_id}"
            )
            
        except json.JSONDecodeError as e:
            self.logger.warning(f"Invalid JSON in Pub/Sub message: {e}")
        except Exception as e:
            self.logger.error(f"Error processing Pub/Sub message: {e}")
    
    async def _broadcast_to_user(
        self, 
        manager_id: str, 
        user_id: str, 
        message: str
    ) -> None:
        """
        Broadcast a message to all connections for a specific user.
        
        Args:
            manager_id: Manager ID
            user_id: User ID
            message: JSON message string to send
        """
        user_key = self._get_user_key(manager_id, user_id)
        
        if user_key not in self.connections:
            return
        
        disconnected = set()
        
        for websocket in self.connections[user_key].copy():
            try:
                await websocket.send_text(message)
            except Exception as e:
                self.logger.warning(
                    f"Failed to send to WebSocket for {user_key}: {e}"
                )
                disconnected.add(websocket)
        
        # Remove disconnected clients
        for websocket in disconnected:
            self.connections[user_key].discard(websocket)
        
        # Clean up empty connection sets
        if user_key in self.connections and not self.connections[user_key]:
            del self.connections[user_key]
    
    async def broadcast_alert_event(self, event: AlertEvent) -> None:
        """
        Broadcast an alert event directly (without going through Redis Pub/Sub).
        Used for local event handling.
        
        Args:
            event: The AlertEvent to broadcast
        """
        manager_id = event.alert.manager_id
        user_id = event.alert.user_id
        
        ws_message = {
            "type": "ALERT_EVENT",
            "timestamp": utc_now().isoformat(),
            "event": json.loads(event.model_dump_json())
        }
        
        await self._broadcast_to_user(
            manager_id, user_id, json.dumps(ws_message)
        )
    
    def get_connection_count(self) -> int:
        """Get total number of active connections."""
        return sum(len(conns) for conns in self.connections.values())
    
    def get_connection_stats(self) -> Dict[str, int]:
        """Get connection statistics by user."""
        return {
            user_key: len(connections) 
            for user_key, connections in self.connections.items()
        }
    
    async def send_heartbeat(self) -> None:
        """Send heartbeat to all connected clients."""
        if not self.connections:
            return
        
        heartbeat_msg = json.dumps({
            "type": "HEARTBEAT",
            "timestamp": utc_now().isoformat()
        })
        
        disconnected_by_user: Dict[str, Set[WebSocket]] = {}
        
        for user_key, connections in list(self.connections.items()):
            for websocket in connections.copy():
                try:
                    await websocket.send_text(heartbeat_msg)
                except Exception:
                    if user_key not in disconnected_by_user:
                        disconnected_by_user[user_key] = set()
                    disconnected_by_user[user_key].add(websocket)
        
        # Clean up disconnected clients
        for user_key, disconnected in disconnected_by_user.items():
            if user_key in self.connections:
                self.connections[user_key] -= disconnected
                if not self.connections[user_key]:
                    del self.connections[user_key]
        
        if disconnected_by_user:
            total_removed = sum(len(d) for d in disconnected_by_user.values())
            self.logger.info(
                f"Removed {total_removed} disconnected alert WebSocket clients"
            )


# Global instance for dependency injection
alert_websocket_manager = AlertWebSocketManager()


def get_alert_websocket_manager() -> AlertWebSocketManager:
    """Dependency to get the alert WebSocket manager instance."""
    return alert_websocket_manager
