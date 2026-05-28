"""
Manager security management for the Odyssey Health system.
Handles manager configurations and JWT authentication for user API access.
"""

import json
import logging
from typing import Dict, Optional

from ..models import ManagerConfig, ManagerJWTPayload
from ..core.redis_manager import RedisManager
from ..core.config import ConfigManager
from ..utils.datetime_utils import utc_now
from ..utils.logging_utils import setup_logging


class ManagerManager:
    """
    Manages manager configurations and JWT authentication for user API access.
    """
    
    def __init__(self, redis_manager: RedisManager):
        self.redis_manager = redis_manager
        self.manager_config = ConfigManager.get_manager_security_config()
        self.managers_cache: Dict[str, ManagerConfig] = {}
        self.cache_loaded = False
        self.logger = setup_logging("manager-manager")
    
    async def load_manager_configurations(self) -> Dict[str, ManagerConfig]:
        """
        Load manager configurations from file and cache them.
        Returns dictionary mapping manager_id to ManagerConfig.
        """
        import os
        
        config_file_path = self.manager_config["config_file_path"]
        
        # Check if file exists
        if not os.path.exists(config_file_path):
            self.logger.warning(f"Manager config file not found: {config_file_path}")
            return {}
        
        try:
            with open(config_file_path, 'r') as f:
                config_data = json.load(f)
            
            # Validate that it's a list
            if not isinstance(config_data, list):
                raise ValueError("Manager config file must contain a JSON array")
            
            managers = {}
            for manager_data in config_data:
                try:
                    manager = ManagerConfig.model_validate(manager_data)
                    managers[manager.id] = manager
                    self.logger.info(f"Loaded manager config: {manager.id}")
                except Exception as e:
                    self.logger.error(f"Invalid manager config: {e}")
                    continue
            
            # Cache the configurations
            self.managers_cache = managers
            self.cache_loaded = True
            
            # Also cache in Redis for performance
            await self._cache_managers_in_redis(managers)
            
            self.logger.info(f"Loaded {len(managers)} manager configurations")
            return managers
            
        except Exception as e:
            self.logger.error(f"Failed to load manager configurations: {e}")
            return {}
    
    async def _cache_managers_in_redis(self, managers: Dict[str, ManagerConfig]):
        """Cache manager configurations in Redis for fast access"""
        if not self.redis_manager.redis_client:
            return
        
        try:
            # Store each manager config
            for manager_id, manager in managers.items():
                key = f"manager_config:{manager_id}"
                await self.redis_manager.redis_client.setex(
                    key,
                    self.manager_config["jwt_cache_ttl_seconds"],
                    manager.model_dump_json()
                )
            
            # Store manager index
            manager_ids = list(managers.keys())
            await self.redis_manager.redis_client.setex(
                "manager_index",
                self.manager_config["jwt_cache_ttl_seconds"],
                json.dumps(manager_ids)
            )
            
        except Exception as e:
            self.logger.error(f"Failed to cache managers in Redis: {e}")
    
    async def _clear_manager_cache(self):
        """Clear both memory and Redis cache for manager configurations"""
        # Clear memory cache
        self.managers_cache.clear()
        self.cache_loaded = False
        self.logger.info("Memory cache cleared for manager configurations")
        
        # Clear Redis cache
        if not self.redis_manager.redis_client:
            self.logger.warning("Redis client not available for cache clearing")
            return
        
        try:
            # Get all manager keys from Redis
            manager_keys = await self.redis_manager.redis_client.keys("manager_config:*")
            if manager_keys:
                deleted_count = await self.redis_manager.redis_client.delete(*manager_keys)
                self.logger.info(f"Cleared {deleted_count} manager config cache entries from Redis")
            else:
                self.logger.info("No manager config cache entries to clear from Redis")
            
            # Clear manager index
            index_deleted = await self.redis_manager.redis_client.delete("manager_index")
            if index_deleted:
                self.logger.info("Cleared manager index from Redis")
            
            # Clear JWT verification cache (since manager configs changed)
            jwt_keys = await self.redis_manager.redis_client.keys("manager_jwt_verification:*")
            if jwt_keys:
                jwt_deleted_count = await self.redis_manager.redis_client.delete(*jwt_keys)
                self.logger.info(f"Cleared {jwt_deleted_count} JWT verification cache entries from Redis")
            else:
                self.logger.info("No JWT verification cache entries to clear from Redis")
            
            self.logger.info("Manager cache cleared successfully from Redis")
            
        except Exception as e:
            self.logger.error(f"Failed to clear manager cache in Redis: {e}")
            # Re-raise to ensure calling code knows about the failure
            raise
    
    async def reload_manager_configurations(self) -> Dict[str, ManagerConfig]:
        """
        Force reload manager configurations from file, clearing all caches.
        This is useful after bootstrap or when configurations are updated externally.
        """
        self.logger.info("Reloading manager configurations...")
        
        # Clear all caches first
        await self._clear_manager_cache()
        
        # Load fresh configurations
        managers = await self.load_manager_configurations()
        
        self.logger.info(f"Manager configurations reloaded successfully: {len(managers)} managers")
        return managers
    
    async def get_manager_config(self, manager_id: str) -> Optional[ManagerConfig]:
        """
        Get manager configuration by ID.
        First checks cache, then Redis, then loads from file if needed.
        """
        # Check memory cache first
        if self.cache_loaded and manager_id in self.managers_cache:
            return self.managers_cache[manager_id]
        
        # Check Redis cache
        if self.redis_manager.redis_client:
            try:
                key = f"manager_config:{manager_id}"
                config_json = await self.redis_manager.redis_client.get(key)
                if config_json:
                    return ManagerConfig.model_validate_json(config_json)
            except Exception as e:
                self.logger.error(f"Failed to get manager config from Redis: {e}")
        
        # Load from file if not in cache
        if not self.cache_loaded:
            await self.load_manager_configurations()
            if manager_id in self.managers_cache:
                return self.managers_cache[manager_id]
        
        return None
    
    # JWT verification methods moved to centralized JWTValidator class
    # These methods are deprecated and should not be used directly
    
    def extract_manager_and_user_ids(self, jwt_payload: ManagerJWTPayload) -> tuple[str, str]:
        """
        Extract manager ID and user ID from JWT payload.
        Returns (manager_id, user_id) tuple.
        """
        manager_id = jwt_payload.iss
        user_id = jwt_payload.sub
        
        if not manager_id:
            raise ValueError("Manager ID (iss claim) not found in JWT token")
        if not user_id:
            raise ValueError("User ID not found in JWT token")
        
        return manager_id, user_id
