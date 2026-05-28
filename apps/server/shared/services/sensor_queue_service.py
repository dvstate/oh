"""
Sensor queue service for managing sensor data queuing operations.
Handles Redis-based sensor data queue for Health Check Workers.
"""

import logging
from typing import List, Optional

from ..models import SensorData
from ..core.redis_manager import RedisManager


logger = logging.getLogger(__name__)


class SensorQueueService:
    """
    Service for managing sensor data queue operations.
    Provides high-level interface for sensor data queuing in Redis.
    """
    
    QUEUE_KEY = "sensor_data_queue"
    
    def __init__(self, redis_manager: RedisManager):
        self.redis_manager = redis_manager
    
    async def queue_sensor_data(self, sensor_data: SensorData) -> None:
        """
        Queue sensor data for processing by Health Check Workers.
        
        Args:
            sensor_data: The sensor data to queue
        """
        if not self.redis_manager.redis_client:
            raise RuntimeError("Redis client not connected")
        
        data_json = sensor_data.model_dump_json()
        await self.redis_manager.redis_client.lpush(self.QUEUE_KEY, data_json)
        logger.debug(f"Queued sensor data for {sensor_data.SensorId}")
    
    async def get_sensor_data_batch(self, batch_size: int = 10) -> List[SensorData]:
        """
        Get a batch of sensor data for processing.
        
        Args:
            batch_size: Number of items to retrieve
            
        Returns:
            List of SensorData objects
        """
        if not self.redis_manager.redis_client:
            raise RuntimeError("Redis client not connected")
        
        if batch_size <= 0:
            return []

        # Atomically pop the oldest items from the tail. Producers LPUSH new
        # items at the head, so RPOP preserves FIFO ordering across workers.
        data_list = await self.redis_manager.redis_client.rpop(
            self.QUEUE_KEY,
            count=batch_size,
        )
        if not data_list:
            return []
        if isinstance(data_list, (str, bytes, bytearray)):
            data_list = [data_list]
        
        # Parse JSON data back to SensorData objects
        sensor_data_batch = []
        for data_json in data_list:
            try:
                sensor_data = SensorData.model_validate_json(data_json)
                sensor_data_batch.append(sensor_data)
            except Exception as e:
                logger.error(f"Failed to parse sensor data: {e}")
        
        return sensor_data_batch
    
    async def get_queue_length(self) -> int:
        """
        Get current queue length.
        
        Returns:
            Number of items in queue
        """
        if not self.redis_manager.redis_client:
            raise RuntimeError("Redis client not connected")
        
        return await self.redis_manager.redis_client.llen(self.QUEUE_KEY)
    
    async def peek_queue_items(self, offset: int = 0, count: int = 50) -> List[dict]:
        """
        Peek at items in the queue without removing them.
        Returns raw dicts (not SensorData) so callers get the full JSON shape
        even if parsing fails for individual items.
        
        Items are returned newest-first (index 0 = most recently pushed).
        
        Args:
            offset: Starting position in the list (0 = newest)
            count: Number of items to return
            
        Returns:
            List of dicts representing queued sensor data items
        """
        if not self.redis_manager.redis_client:
            raise RuntimeError("Redis client not connected")
        
        import json
        
        items = await self.redis_manager.redis_client.lrange(
            self.QUEUE_KEY, offset, offset + count - 1
        )
        
        results = []
        for idx, raw in enumerate(items):
            try:
                data = json.loads(raw)
                data["_queue_position"] = offset + idx
                results.append(data)
            except Exception as e:
                results.append({
                    "_queue_position": offset + idx,
                    "_parse_error": str(e),
                    "_raw_preview": str(raw)[:200],
                })
        
        return results

    async def get_oldest_item(self) -> Optional[SensorData]:
        """
        Get the oldest item in queue without removing it.
        
        Returns:
            Oldest SensorData in queue or None if queue is empty
        """
        if not self.redis_manager.redis_client:
            raise RuntimeError("Redis client not connected")
        
        # Get the oldest item (rightmost in list)
        oldest_item_json = await self.redis_manager.redis_client.lindex(self.QUEUE_KEY, -1)
        if oldest_item_json:
            try:
                return SensorData.model_validate_json(oldest_item_json)
            except Exception as e:
                logger.error(f"Failed to parse oldest sensor data: {e}")
        
        return None
    
    async def clear_queue(self) -> int:
        """
        Clear all items from the queue.
        
        Returns:
            Number of items cleared
        """
        if not self.redis_manager.redis_client:
            raise RuntimeError("Redis client not connected")
        
        current_length = await self.get_queue_length()
        if current_length > 0:
            await self.redis_manager.redis_client.delete(self.QUEUE_KEY)
            logger.warning(f"Cleared {current_length} items from sensor queue")
        
        return current_length
