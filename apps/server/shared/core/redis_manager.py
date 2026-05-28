"""
Redis connection management for the Odyssey Health system.
Provides basic Redis client lifecycle and connection management.
"""

import logging
from typing import Optional
import redis.asyncio as redis

from .config import ConfigManager


logger = logging.getLogger(__name__)


class RedisManager:
    """
    Manages Redis connection lifecycle for the Odyssey Health system.
    Provides the Redis client for use by service layers.
    """
    
    def __init__(self, redis_url: str = None):
        """
        Initialize Redis manager.
        
        Args:
            redis_url: Redis connection URL. If not provided, uses ConfigManager.
        """
        self.redis_url = redis_url or ConfigManager.get_redis_url()
        self.redis_client: Optional[redis.Redis] = None
        
    async def connect(self):
        """Establish Redis connection."""
        try:
            self.redis_client = redis.from_url(self.redis_url, decode_responses=True)
            logger.info("Redis connection established")
        except Exception as e:
            logger.error(f"Failed to connect to Redis: {e}")
            raise
        
    async def disconnect(self):
        """Close Redis connection."""
        if self.redis_client:
            try:
                await self.redis_client.close()
                logger.info("Redis connection closed")
            except Exception as e:
                logger.error(f"Error closing Redis connection: {e}")
    
    async def ping(self) -> bool:
        """
        Check if Redis connection is alive.
        
        Returns:
            True if Redis responds to ping, False otherwise
        """
        if not self.redis_client:
            return False
        
        try:
            await self.redis_client.ping()
            return True
        except Exception:
            return False
    
    async def get_info(self) -> dict:
        """
        Get Redis server information.
        
        Returns:
            Dictionary with Redis server information
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        return await self.redis_client.info()
