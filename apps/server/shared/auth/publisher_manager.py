"""
Publisher security management for the Odyssey Health system.
Handles publisher configurations and JWT authentication for sensor data publishing.
"""

import json
import logging
from typing import Dict, Optional

from ..models import PublisherConfig, PublisherJWTPayload
from ..core.redis_manager import RedisManager
from ..core.config import ConfigManager
from ..utils.datetime_utils import utc_now
from ..utils.logging_utils import setup_logging


class PublisherManager:
    """
    Manages publisher configurations and JWT authentication for sensor data publishing.
    """
    
    def __init__(self, redis_manager: RedisManager):
        self.redis_manager = redis_manager
        self.publisher_config = ConfigManager.get_publisher_security_config()
        self.publishers_cache: Dict[str, PublisherConfig] = {}
        self.cache_loaded = False
        self.logger = setup_logging("publisher-manager")
    
    async def load_publisher_configurations(self) -> Dict[str, PublisherConfig]:
        """
        Load publisher configurations from file and cache them.
        Returns dictionary mapping publisher_id to PublisherConfig.
        """
        import os
        
        config_file_path = self.publisher_config["config_file_path"]
        
        # Check if file exists
        if not os.path.exists(config_file_path):
            self.logger.warning(f"Publisher config file not found: {config_file_path}")
            return {}
        
        try:
            with open(config_file_path, 'r') as f:
                config_data = json.load(f)
            
            # Validate that it's a list
            if not isinstance(config_data, list):
                raise ValueError("Publisher config file must contain a JSON array")
            
            publishers = {}
            for publisher_data in config_data:
                try:
                    publisher = PublisherConfig.model_validate(publisher_data)
                    publishers[publisher.id] = publisher
                    self.logger.info(f"Loaded publisher config: {publisher.id}")
                except Exception as e:
                    self.logger.error(f"Invalid publisher config: {e}")
                    continue
            
            # Cache the configurations
            self.publishers_cache = publishers
            self.cache_loaded = True
            
            # Also cache in Redis for performance
            await self._cache_publishers_in_redis(publishers)
            
            self.logger.info(f"Loaded {len(publishers)} publisher configurations")
            return publishers
            
        except Exception as e:
            self.logger.error(f"Failed to load publisher configurations: {e}")
            return {}
    
    async def _cache_publishers_in_redis(self, publishers: Dict[str, PublisherConfig]):
        """Cache publisher configurations in Redis for fast access"""
        if not self.redis_manager.redis_client:
            return
        
        try:
            # Store each publisher config
            for publisher_id, publisher in publishers.items():
                key = f"publisher_config:{publisher_id}"
                await self.redis_manager.redis_client.setex(
                    key,
                    self.publisher_config["jwt_cache_ttl_seconds"],
                    publisher.model_dump_json()
                )
            
            # Store publisher index
            publisher_ids = list(publishers.keys())
            await self.redis_manager.redis_client.setex(
                "publisher_index",
                self.publisher_config["jwt_cache_ttl_seconds"],
                json.dumps(publisher_ids)
            )
            
        except Exception as e:
            self.logger.error(f"Failed to cache publishers in Redis: {e}")
    
    async def get_publisher_config(self, publisher_id: str) -> Optional[PublisherConfig]:
        """
        Get publisher configuration by ID.
        First checks cache, then Redis, then loads from file if needed.
        """
        # Check memory cache first
        if self.cache_loaded and publisher_id in self.publishers_cache:
            return self.publishers_cache[publisher_id]
        
        # Check Redis cache
        if self.redis_manager.redis_client:
            try:
                key = f"publisher_config:{publisher_id}"
                config_json = await self.redis_manager.redis_client.get(key)
                if config_json:
                    return PublisherConfig.model_validate_json(config_json)
            except Exception as e:
                self.logger.error(f"Failed to get publisher config from Redis: {e}")
        
        # Load from file if not in cache
        if not self.cache_loaded:
            await self.load_publisher_configurations()
            if publisher_id in self.publishers_cache:
                return self.publishers_cache[publisher_id]
        
        return None
    
    async def verify_jwt_token(self, token: str, publisher_id: str, sensor_id: str) -> Optional[PublisherJWTPayload]:
        """
        Verify JWT token using publisher's public key and validate payload.
        Returns payload if valid, None if invalid.
        """
        import jwt
        from cryptography.hazmat.primitives import serialization
        
        try:
            # Get publisher configuration
            publisher_config = await self.get_publisher_config(publisher_id)
            if not publisher_config:
                self.logger.warning(f"Publisher not found: {publisher_id}")
                return None
            
            # Check if sensor ID is allowed for this publisher
            if sensor_id not in publisher_config.sensorIds:
                self.logger.warning(f"Sensor ID {sensor_id} not allowed for publisher {publisher_id}")
                return None
            
            # Load public key
            try:
                public_key = serialization.load_pem_public_key(
                    publisher_config.publicKey.encode('utf-8')
                )
            except Exception as e:
                self.logger.error(f"Failed to load public key for publisher {publisher_id}: {e}")
                return None
            
            # Verify JWT token
            try:
                payload = jwt.decode(
                    token,
                    public_key,
                    algorithms=["RS256"],
                    options={
                        "verify_exp": True,
                        "verify_iat": True,
                        "require": ["publisher_id", "sensor_id"]
                    }
                )
            except jwt.ExpiredSignatureError:
                self.logger.warning(f"JWT token expired for publisher {publisher_id}")
                return None
            except jwt.InvalidTokenError as e:
                self.logger.warning(f"Invalid JWT token for publisher {publisher_id}: {e}")
                return None
            
            # Validate payload structure
            try:
                jwt_payload = PublisherJWTPayload.model_validate(payload)
            except Exception as e:
                self.logger.warning(f"Invalid JWT payload structure: {e}")
                return None
            
            # Validate payload contents
            if jwt_payload.publisher_id != publisher_id:
                self.logger.warning(f"JWT publisher_id mismatch: expected {publisher_id}, got {jwt_payload.publisher_id}")
                return None
            
            if jwt_payload.sensor_id != sensor_id:
                self.logger.warning(f"JWT sensor_id mismatch: expected {sensor_id}, got {jwt_payload.sensor_id}")
                return None
            
            # Check token age if iat is present
            if jwt_payload.iat:
                token_age = utc_now().timestamp() - jwt_payload.iat
                max_age = self.publisher_config["jwt_max_age_seconds"]
                if token_age > max_age:
                    self.logger.warning(f"JWT token too old: {token_age}s > {max_age}s")
                    return None
            
            self.logger.debug(f"JWT token verified successfully for publisher {publisher_id}, sensor {sensor_id}")
            return jwt_payload
            
        except Exception as e:
            self.logger.error(f"JWT verification error: {e}")
            return None
    
    async def cache_jwt_verification_result(self, token_hash: str, result: bool, ttl_seconds: int = None):
        """Cache JWT verification result to avoid repeated verification of the same token"""
        if not self.redis_manager.redis_client:
            return
        
        ttl = ttl_seconds or self.publisher_config["jwt_cache_ttl_seconds"]
        cache_key = f"jwt_verification:{token_hash}"
        
        try:
            await self.redis_manager.redis_client.setex(
                cache_key,
                ttl,
                "valid" if result else "invalid"
            )
        except Exception as e:
            self.logger.error(f"Failed to cache JWT verification result: {e}")
    
    async def get_cached_jwt_verification_result(self, token_hash: str) -> Optional[bool]:
        """Get cached JWT verification result"""
        if not self.redis_manager.redis_client:
            return None
        
        cache_key = f"jwt_verification:{token_hash}"
        
        try:
            result = await self.redis_manager.redis_client.get(cache_key)
            if result == "valid":
                return True
            elif result == "invalid":
                return False
            return None
        except Exception as e:
            self.logger.error(f"Failed to get cached JWT verification result: {e}")
            return None
    
    def is_publisher_security_enabled(self) -> bool:
        """Check if publisher security is enabled"""
        return self.publisher_config["enabled"]
