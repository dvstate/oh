"""
Devtools service layer for Redis data inspection and debugging.
Provides comprehensive Redis data analysis and monitoring capabilities.
"""

import asyncio
import logging
from datetime import datetime, timezone
from typing import Dict, List, Optional, Any, Union
import redis.asyncio as redis

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))

from shared.core.redis_manager import RedisManager
from shared.models import HealthCheckResult, SensorData
from shared.services import SensorQueueService, HealthCheckCacheService


logger = logging.getLogger(__name__)


class DevtoolsService:
    """
    Service class for devtools operations.
    Provides comprehensive Redis inspection and debugging capabilities.
    """
    
    def __init__(self, redis_manager: RedisManager):
        self.redis_manager = redis_manager
        self.redis_client = redis_manager.redis_client
        self.sensor_queue_service = SensorQueueService(redis_manager)
        self.health_check_cache_service = HealthCheckCacheService(redis_manager)
    
    async def get_redis_dump(self) -> Dict[str, Any]:
        """
        Get complete Redis data dump with structured organization.
        Returns all Redis data organized by type and pattern.
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        try:
            # Get Redis info
            redis_info = await self._get_redis_info()
            
            # Get all keys
            all_keys = await self.redis_client.keys("*")
            
            # Organize data by type and pattern
            data_by_type = await self._organize_data_by_type(all_keys)
            key_patterns = await self._analyze_key_patterns(all_keys)
            raw_dump = await self._get_raw_dump(all_keys)
            
            return {
                "redis_info": redis_info,
                "data_by_type": data_by_type,
                "key_patterns": key_patterns,
                "raw_dump": raw_dump,
                "timestamp": datetime.now(timezone.utc).isoformat()
            }
            
        except Exception as e:
            logger.error(f"Failed to get Redis dump: {e}")
            raise
    
    async def get_redis_keys(self, pattern: str = "*", limit: int = 100, offset: int = 0) -> Dict[str, Any]:
        """
        Get Redis keys with metadata and optional filtering.
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        try:
            # Get keys matching pattern
            all_keys = await self.redis_client.keys(pattern)
            total_keys = len(all_keys)
            
            # Apply pagination
            paginated_keys = all_keys[offset:offset + limit]
            
            # Get key metadata
            keys_with_metadata = []
            for key in paginated_keys:
                metadata = await self._get_key_metadata(key)
                keys_with_metadata.append(metadata)
            
            # Analyze patterns
            pattern_analysis = await self._analyze_key_patterns(all_keys)
            
            return {
                "total_keys": total_keys,
                "filtered_keys": len(paginated_keys),
                "offset": offset,
                "limit": limit,
                "keys": keys_with_metadata,
                "patterns": pattern_analysis,
                "timestamp": datetime.now(timezone.utc).isoformat()
            }
            
        except Exception as e:
            logger.error(f"Failed to get Redis keys: {e}")
            raise
    
    
    async def get_queue_status(self) -> Dict[str, Any]:
        """
        Get sensor data queue status and processing metrics.
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        try:
            # Get current queue length using the service
            current_length = await self.sensor_queue_service.get_queue_length()
            
            # Get queue health indicators
            queue_health = "normal"
            warnings = []
            
            if current_length > 10000:
                queue_health = "high_load"
                warnings.append("Queue length is high - may indicate processing bottleneck")
            elif current_length > 50000:
                queue_health = "critical"
                warnings.append("Queue length is critical - immediate attention required")
            
            # Get oldest item age (if queue has items)
            oldest_item_age_seconds = 0
            if current_length > 0:
                oldest_item = await self.sensor_queue_service.get_oldest_item()
                if oldest_item:
                    # oldest_item.Time is already a datetime object
                    item_time = oldest_item.Time
                    if item_time.tzinfo is None:
                        # Make timezone-aware if needed
                        item_time = item_time.replace(tzinfo=timezone.utc)
                    
                    now = datetime.now(timezone.utc)
                    oldest_item_age_seconds = int((now - item_time).total_seconds())
            
            # Calculate processing rate (simplified - in production would use historical data)
            processing_rate = await self._estimate_processing_rate(
                self.sensor_queue_service.QUEUE_KEY, current_length
            )
            
            return {
                "queue_name": self.sensor_queue_service.QUEUE_KEY,
                "current_length": current_length,
                "status": "healthy" if queue_health == "normal" else queue_health,
                "processing_rate": processing_rate,
                "oldest_item_age_seconds": oldest_item_age_seconds,
                "queue_health": queue_health,
                "warnings": warnings,
                "timestamp": datetime.now(timezone.utc).isoformat()
            }
            
        except Exception as e:
            logger.error(f"Failed to get queue status: {e}")
            raise
    
    async def get_health_checks(self, group_id: Optional[str] = None) -> Dict[str, Any]:
        """
        Get all cached health check results with optional group filtering.
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not connected")
        
        try:
            # Get health check results using the service
            if group_id:
                health_check_results = await self.health_check_cache_service.get_health_check_results_by_group(group_id)
            else:
                health_check_results = await self.health_check_cache_service.get_all_health_check_results()
            
            # Get summary from service
            summary_data = await self.health_check_cache_service.get_health_check_summary()
            
            # Format health checks for response
            health_checks = []
            for result in health_check_results:
                # Calculate age
                now = datetime.now(timezone.utc)
                result_time = datetime.fromisoformat(result.timestamp.replace('Z', '+00:00'))
                age_seconds = int((now - result_time).total_seconds())
                
                health_check_entry = {
                    "id": result.health_check_id,
                    "group_id": result.group_id,
                    "value": result.value,
                    "timestamp": result.timestamp,
                    "sensor_data_timestamp": result.sensor_data_timestamp,
                    "age_seconds": age_seconds
                }
                
                health_checks.append(health_check_entry)
            
            return {
                "total_health_checks": len(health_checks),
                "by_group": summary_data["by_group"],
                "health_checks": health_checks,
                "summary": summary_data["health_status"],
                "filter_applied": {"group_id": group_id} if group_id else None,
                "timestamp": datetime.now(timezone.utc).isoformat()
            }
            
        except Exception as e:
            logger.error(f"Failed to get health checks: {e}")
            raise
    
    async def _get_redis_info(self) -> Dict[str, Any]:
        """Get Redis server information and statistics."""
        try:
            info = await self.redis_manager.get_info()
            return {
                "connection_status": "connected",
                "redis_version": info.get("redis_version", "unknown"),
                "used_memory": info.get("used_memory_human", "unknown"),
                "connected_clients": info.get("connected_clients", 0),
                "total_commands_processed": info.get("total_commands_processed", 0),
                "keyspace_hits": info.get("keyspace_hits", 0),
                "keyspace_misses": info.get("keyspace_misses", 0),
                "uptime_in_seconds": info.get("uptime_in_seconds", 0)
            }
        except Exception as e:
            logger.error(f"Failed to get Redis info: {e}")
            return {"connection_status": "error", "error": str(e)}
    
    async def _organize_data_by_type(self, keys: List[str]) -> Dict[str, Dict[str, Any]]:
        """Organize Redis data by data type."""
        data_by_type = {
            "strings": {},
            "lists": {},
            "sets": {},
            "hashes": {},
            "sorted_sets": {}
        }
        
        for key in keys:
            try:
                key_type = await self.redis_client.type(key)
                
                if key_type == "string":
                    value = await self.redis_client.get(key)
                    data_by_type["strings"][key] = value
                elif key_type == "list":
                    length = await self.redis_client.llen(key)
                    data_by_type["lists"][key] = {"length": length}
                elif key_type == "set":
                    members = await self.redis_client.smembers(key)
                    data_by_type["sets"][key] = list(members)
                elif key_type == "hash":
                    hash_data = await self.redis_client.hgetall(key)
                    data_by_type["hashes"][key] = hash_data
                elif key_type == "zset":
                    zset_data = await self.redis_client.zrange(key, 0, -1, withscores=True)
                    data_by_type["sorted_sets"][key] = zset_data
                    
            except Exception as e:
                logger.error(f"Failed to get data for key {key}: {e}")
        
        return data_by_type
    
    async def _analyze_key_patterns(self, keys: List[str]) -> Dict[str, int]:
        """Analyze key patterns and count occurrences."""
        patterns = {}
        
        for key in keys:
            # Extract pattern (everything before the first colon, or the whole key)
            if ":" in key:
                pattern = key.split(":")[0] + ":*"
            else:
                pattern = key
            
            if pattern not in patterns:
                patterns[pattern] = 0
            patterns[pattern] += 1
        
        return patterns
    
    async def _get_raw_dump(self, keys: List[str]) -> Dict[str, Any]:
        """Get raw key-value dump (limited to prevent memory issues)."""
        raw_dump = {}
        
        # Limit to first 100 keys to prevent memory issues
        limited_keys = keys[:100]
        
        for key in limited_keys:
            try:
                key_type = await self.redis_client.type(key)
                
                if key_type == "string":
                    raw_dump[key] = await self.redis_client.get(key)
                else:
                    raw_dump[key] = f"<{key_type}>"
                    
            except Exception as e:
                raw_dump[key] = f"<error: {str(e)}>"
        
        if len(keys) > 100:
            raw_dump["_note"] = f"Showing first 100 keys out of {len(keys)} total keys"
        
        return raw_dump
    
    async def _get_key_metadata(self, key: str) -> Dict[str, Any]:
        """Get metadata for a specific key."""
        try:
            key_type = await self.redis_client.type(key)
            ttl = await self.redis_client.ttl(key)
            
            # Get size estimate
            size = 0
            if key_type == "string":
                value = await self.redis_client.get(key)
                size = len(str(value)) if value else 0
            elif key_type == "list":
                size = await self.redis_client.llen(key)
            elif key_type == "set":
                size = await self.redis_client.scard(key)
            elif key_type == "hash":
                size = await self.redis_client.hlen(key)
            elif key_type == "zset":
                size = await self.redis_client.zcard(key)
            
            return {
                "key": key,
                "type": key_type,
                "ttl": ttl if ttl > 0 else None,
                "size": size,
                "last_modified": None  # Redis doesn't track this by default
            }
            
        except Exception as e:
            logger.error(f"Failed to get metadata for key {key}: {e}")
            return {
                "key": key,
                "type": "unknown",
                "ttl": None,
                "size": 0,
                "error": str(e)
            }
    
    
    async def _estimate_processing_rate(self, queue_name: str, current_length: int) -> Dict[str, Union[float, int]]:
        """Estimate processing rate (simplified implementation)."""
        # In a real implementation, this would track historical data
        # For now, return estimated values based on queue length
        
        if current_length == 0:
            return {
                "items_per_second": 0.0,
                "last_minute": 0,
                "last_hour": 0
            }
        
        # Simplified estimation
        estimated_rate = max(1.0, min(100.0, current_length / 10))
        
        return {
            "items_per_second": round(estimated_rate, 1),
            "last_minute": int(estimated_rate * 60),
            "last_hour": int(estimated_rate * 3600)
        }
