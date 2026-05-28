"""
Configuration management for the Odyssey Health system.
Handles environment variable-based configuration with sensible defaults.
"""

import os
from typing import Dict, Any


class ConfigManager:
    """
    Manages configuration for services with environment variable support.
    """
    
    @staticmethod
    def get_redis_url() -> str:
        """Get Redis URL from environment or default"""
        return os.getenv("REDIS_URL", "redis://localhost:6379")
        
    @staticmethod
    def get_influxdb_config() -> Dict[str, str]:
        """Get InfluxDB configuration from environment or defaults"""
        return {
            "url": os.getenv("INFLUXDB_URL", "http://localhost:8087"),
            "token": os.getenv("INFLUXDB_TOKEN", ""),
            "org": os.getenv("INFLUXDB_ORG", "odyssey"),
            "bucket": os.getenv("INFLUXDB_BUCKET", "sensor_data")
        }
        
    @staticmethod
    def get_server_config() -> Dict[str, Any]:
        """Get server configuration from environment or defaults"""
        return {
            "host": os.getenv("SERVER_HOST", "0.0.0.0"),
            "port": int(os.getenv("SERVER_PORT", "8000")),
            "log_level": os.getenv("LOG_LEVEL", "INFO"),
            "max_websocket_connections": int(os.getenv("MAX_WEBSOCKET_CONNECTIONS", "1000")),
            "ping_interval_seconds": int(os.getenv("PING_INTERVAL_SECONDS", "30"))
        }
    
    
    @staticmethod
    def get_publisher_security_config() -> Dict[str, Any]:
        """Get publisher security configuration from environment or defaults"""
        return {
            "enabled": os.getenv("PUBLISHER_SECURITY_ENABLED", "false").lower() == "true",
            "config_file_path": os.getenv("PUBLISHER_CONFIG_FILE", "config/publishers.json"),
            "jwt_cache_ttl_seconds": int(os.getenv("JWT_CACHE_TTL_SECONDS", "300")),  # 5 minutes
            "jwt_max_age_seconds": int(os.getenv("JWT_MAX_AGE_SECONDS", "3600"))  # 1 hour
        }
    
    @staticmethod
    def get_manager_security_config() -> Dict[str, Any]:
        """Get manager security configuration from environment or defaults"""
        return {
            "enabled": True,  # Manager security is always enabled
            "config_file_path": os.getenv("MANAGER_CONFIG_FILE", "config/managers.json"),
            "jwt_cache_ttl_seconds": int(os.getenv("JWT_CACHE_TTL_SECONDS", "300")),  # 5 minutes
            "jwt_max_age_seconds": int(os.getenv("JWT_MAX_AGE_SECONDS", "3600"))  # 1 hour
        }
