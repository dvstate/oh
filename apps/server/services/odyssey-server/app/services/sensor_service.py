"""
Sensor data processing service for Odyssey Server.
Handles sensor data ingestion, queuing, and broadcasting.
"""

import time
from typing import Optional, Dict, Any

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..'))

from shared.models import SensorData
from shared.utils import calculate_network_latency, utc_now, setup_logging
from shared.services import SensorQueueService
from app.core.dependencies import get_redis_manager
from app.api.websocket.manager import get_websocket_manager
from app.utils.performance import get_performance_tracker
from app.api.dashboard.service import get_sensor_activity_tracker


class SensorService:
    """Service for handling sensor data operations."""
    
    def __init__(self):
        self.logger = setup_logging("sensor-service")
        redis_manager = get_redis_manager()
        self.sensor_queue_service = SensorQueueService(redis_manager)
        self.websocket_manager = get_websocket_manager()
        self.performance_tracker = get_performance_tracker()
    
    async def process_sensor_data(
        self,
        sensor_data: SensorData,
        publisher_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Process incoming sensor data.
        
        Args:
            sensor_data: The sensor data to process
            publisher_id: Optional publisher ID if authenticated via JWT
            username: Optional username if authenticated via user session
            
        Returns:
            Dictionary with processing results
        """
        start_time = time.time()
        server_timestamp = utc_now()
        
        # Calculate network latency
        network_latency_ms = calculate_network_latency(sensor_data.Time, server_timestamp)
        self.performance_tracker.record_network_latency(network_latency_ms)
        
        # Track sensor activity for dashboard
        get_sensor_activity_tracker().record_sensor(sensor_data.SensorId, publisher_id)
        
        # Queue sensor data for Health Check Workers
        await self.queue_sensor_data(sensor_data)
        
        # Broadcast to WebSocket subscribers
        await self.broadcast_sensor_data(sensor_data)
        
        # Record processing time
        processing_time_ms = (time.time() - start_time) * 1000
        self.performance_tracker.record_request_time(processing_time_ms)
        
        # Log the operation
        if publisher_id:
            self.logger.info(f"Sensor data accepted from publisher {publisher_id} for sensor {sensor_data.SensorId}")
        else:
            self.logger.debug(f"Processed sensor data from {sensor_data.SensorId}")
        
        self.logger.debug(f"Processed sensor data from {sensor_data.SensorId} in {processing_time_ms:.2f}ms")
        
        # Build response
        response_data = {
            "status": "accepted",
            "processing_time_ms": processing_time_ms,
            "network_latency_ms": network_latency_ms
        }
        
        if publisher_id:
            response_data["publisher_id"] = publisher_id
        
        return response_data
    
    async def queue_sensor_data(self, sensor_data: SensorData) -> None:
        """
        Queue sensor data for processing by Health Check Workers.
        
        Args:
            sensor_data: The sensor data to queue
        """
        try:
            await self.sensor_queue_service.queue_sensor_data(sensor_data)
        except Exception as e:
            self.logger.error(f"Failed to queue sensor data: {e}")
            # Don't raise - we still want to broadcast even if queuing fails
    
    async def broadcast_sensor_data(self, sensor_data: SensorData) -> None:
        """
        Broadcast sensor data to all WebSocket subscribers.
        
        Args:
            sensor_data: The sensor data to broadcast
        """
        try:
            await self.websocket_manager.broadcast_sensor_data(sensor_data)
        except Exception as e:
            self.logger.error(f"Failed to broadcast sensor data: {e}")
            # Don't raise - this is a non-critical operation


# Global instance for dependency injection
_sensor_service: SensorService | None = None

def get_sensor_service() -> SensorService:
    """Get or create the sensor service singleton."""
    global _sensor_service
    if _sensor_service is None:
        _sensor_service = SensorService()
    return _sensor_service