"""
Configuration management for Odyssey Server.
Centralizes all configuration settings and environment variables.
"""

import os
from typing import Dict, Any
from functools import lru_cache


class Settings:
    """Application settings with environment variable support."""

    def __init__(self):
        # Server Configuration
        self.server_id: str = os.getenv("SERVER_ID", "odyssey-server")
        self.server_host: str = os.getenv("SERVER_HOST", "0.0.0.0")
        self.server_port: int = int(os.getenv("SERVER_PORT", "8000"))
        self.log_level: str = os.getenv("LOG_LEVEL", "INFO")
        self.max_websocket_connections: int = int(
            os.getenv("MAX_WEBSOCKET_CONNECTIONS", "1000"))
        self.ping_interval_seconds: int = int(
            os.getenv("PING_INTERVAL_SECONDS", "30"))

        # Redis Configuration
        self.redis_url: str = os.getenv("REDIS_URL", "redis://localhost:6379")

        # InfluxDB Configuration
        self.influxdb_url: str = os.getenv(
            "INFLUXDB_URL", "http://localhost:8087")
        self.influxdb_token: str = os.getenv("INFLUXDB_TOKEN", "")
        self.influxdb_org: str = os.getenv("INFLUXDB_ORG", "odyssey")
        self.influxdb_bucket: str = os.getenv("INFLUXDB_BUCKET", "sensor_data")

        # Archive Configuration
        self.archive_path: str = os.getenv("ARCHIVE_PATH", "/archives")

        # Publisher Security Configuration
        self.publisher_security_enabled: bool = os.getenv(
            "PUBLISHER_SECURITY_ENABLED", "false").lower() == "true"
        self.publisher_config_file: str = os.getenv(
            "PUBLISHER_CONFIG_FILE", "config/publishers.json")
        self.jwt_cache_ttl_seconds: int = int(
            os.getenv("JWT_CACHE_TTL_SECONDS", "300"))
        self.jwt_max_age_seconds: int = int(
            os.getenv("JWT_MAX_AGE_SECONDS", "3600"))

        # Publisher WebSocket Configuration
        self.publisher_ws_auth_timeout_seconds: int = int(
            os.getenv("PUBLISHER_WS_AUTH_TIMEOUT_SECONDS", "30"))
        self.publisher_ws_fire_and_forget: bool = os.getenv(
            "PUBLISHER_WS_FIRE_AND_FORGET", "false").lower() == "true"

        # API Configuration
        self.api_title: str = "Odyssey Server"
        self.api_description: str = "High-performance sensor data ingestion and streaming server"
        self.api_version: str = "1.0.0"

        # Devtools Configuration
        self.devtools_enabled: bool = os.getenv(
            "DEVTOOLS_ENABLED", "true").lower() == "true"

        # Log Buffer Configuration
        self.log_buffer_enabled: bool = os.getenv(
            "LOG_BUFFER_ENABLED", "true").lower() == "true"
        self.log_buffer_size: int = int(os.getenv("LOG_BUFFER_SIZE", "10000"))
        self.log_buffer_min_level: str = os.getenv(
            "LOG_BUFFER_MIN_LEVEL", "DEBUG")

        # Bootstrap Configuration
        self.admin_bootstrap_token: str = os.getenv(
            "ADMIN_BOOTSTRAP_TOKEN", "")
        self.bootstrap_timeout_hours: int = int(
            os.getenv("BOOTSTRAP_TIMEOUT_HOURS", "24"))
        self.bootstrap_enabled: bool = self.admin_bootstrap_token != ""
        self.managers_config_file: str = os.getenv(
            "MANAGER_CONFIG_FILE", "config/managers.json")

        # CORS Configuration
        self.cors_allow_origins: list = ["*"]  # Configure as needed
        self.cors_allow_credentials: bool = True
        self.cors_allow_methods: list = [
            "GET", "POST", "PUT", "DELETE", "OPTIONS"]
        self.cors_allow_headers: list = [
            "Accept",
            "Accept-Language",
            "Content-Language",
            "Content-Type",
            "Authorization",
            "X-Requested-With",
        ]

    def get_server_config(self) -> Dict[str, Any]:
        """Get server configuration as dictionary."""
        return {
            "host": self.server_host,
            "port": self.server_port,
            "log_level": self.log_level,
            "max_websocket_connections": self.max_websocket_connections,
            "ping_interval_seconds": self.ping_interval_seconds
        }

    def get_auth_config(self) -> Dict[str, Any]:
        """Get authentication configuration as dictionary."""
        return {
            "allow_user_signup": self.allow_user_signup,
            "jwt_secret_key": self.jwt_secret_key,
            "jwt_algorithm": self.jwt_algorithm,
            "jwt_expiration_hours": self.jwt_expiration_hours,
            "bcrypt_rounds": self.bcrypt_rounds
        }

    def get_publisher_security_config(self) -> Dict[str, Any]:
        """Get publisher security configuration as dictionary."""
        return {
            "enabled": self.publisher_security_enabled,
            "config_file_path": self.publisher_config_file,
            "jwt_cache_ttl_seconds": self.jwt_cache_ttl_seconds,
            "jwt_max_age_seconds": self.jwt_max_age_seconds
        }

    def get_manager_security_config(self) -> Dict[str, Any]:
        """Get manager security configuration as dictionary."""
        return {
            "enabled": True,  # Manager security is always enabled
            "config_file_path": self.managers_config_file,
            "jwt_cache_ttl_seconds": self.jwt_cache_ttl_seconds,
            "jwt_max_age_seconds": self.jwt_max_age_seconds
        }


@lru_cache()
def get_settings() -> Settings:
    """Get cached settings instance."""
    return Settings()


# Create a global settings instance
settings = get_settings()
