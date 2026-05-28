"""
Application lifespan management for Odyssey Server.
Handles startup and shutdown operations.
"""
from contextlib import asynccontextmanager
from fastapi import FastAPI
import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
from shared.core.redis_manager import RedisManager
from shared.auth.publisher_manager import PublisherManager
from shared.auth.manager_manager import ManagerManager
from shared.auth.jwt_validator import JWTValidator
from shared.utils.logging_utils import setup_logging
from shared.utils.version_utils import get_version
from shared.utils.log_buffer import initialize_log_buffer, shutdown_log_buffer
from app.core.config import settings
from app.api.websocket.manager import websocket_manager
from app.api.alerts.websocket_manager import alert_websocket_manager
from app.services.bootstrap_service import BootstrapService
from app.services.admin_service import AdminService

# Import the dependency setters (NOT getters - this breaks the circular dependency)
from app.core.dependencies import (
    set_redis_manager,
    set_publisher_manager,
    set_manager_manager,
    set_jwt_validator,
    set_bootstrap_service,
    set_admin_service,
    set_server_version,
)

logger = setup_logging("odyssey-server")

@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Application lifespan manager.
    Handles startup and shutdown operations.
    """
    # Startup
    logger.info("Starting Odyssey Server...")
    
    # Initialize log buffer (do this early to capture all startup logs)
    if settings.log_buffer_enabled:
        initialize_log_buffer(
            max_entries=settings.log_buffer_size,
            min_level=settings.log_buffer_min_level
        )
        logger.info(f"Log buffer initialized: size={settings.log_buffer_size}, min_level={settings.log_buffer_min_level}")
    
    # Load version information
    server_version = get_version()
    set_server_version(server_version)
    logger.info(f"Odyssey Health Server version: {server_version}")
    
    # Connect to Redis
    redis_manager = RedisManager(settings.redis_url)
    await redis_manager.connect()
    set_redis_manager(redis_manager)
    logger.info("Connected to Redis")
    
    # Initialize publisher manager
    publisher_manager = PublisherManager(redis_manager)
    set_publisher_manager(publisher_manager)
    logger.info("Publisher manager initialized")
    
    # Load publisher configurations if security is enabled
    if settings.publisher_security_enabled:
        logger.info("Publisher security is enabled - loading configurations...")
        publishers = await publisher_manager.load_publisher_configurations()
        logger.info(f"Loaded {len(publishers)} publisher configurations")
    else:
        logger.info("Publisher security is disabled")
    
    # Initialize manager manager (always enabled)
    manager_manager = ManagerManager(redis_manager)
    set_manager_manager(manager_manager)
    logger.info("Manager manager initialized")
    
    # Load manager configurations
    logger.info("Loading manager configurations...")
    managers = await manager_manager.load_manager_configurations()
    logger.info(f"Loaded {len(managers)} manager configurations")
    
    # Initialize JWT validator with proper configuration
    manager_config = settings.get_manager_security_config()
    jwt_validator = JWTValidator(redis_manager, manager_config)
    set_jwt_validator(jwt_validator)
    logger.info("JWT validator initialized")
    
    # Initialize bootstrap service with manager_manager dependency
    bootstrap_service = BootstrapService(manager_manager)
    set_bootstrap_service(bootstrap_service)
    logger.info("Bootstrap service initialized")
    
    # Initialize admin service
    admin_service = AdminService()
    set_admin_service(admin_service)
    logger.info("Admin service initialized")
    
    # Start WebSocket ping task
    await websocket_manager.start_ping_task(settings.ping_interval_seconds)
    
    # Start alert WebSocket Pub/Sub subscription
    await alert_websocket_manager.start_pubsub_subscription(redis_manager.redis_client)
    logger.info("Alert WebSocket Pub/Sub subscription started")
    
    logger.info("Odyssey Server started successfully")
    
    yield
    
    # Shutdown
    logger.info("Shutting down Odyssey Server...")
    
    # Stop alert WebSocket Pub/Sub subscription
    await alert_websocket_manager.stop_pubsub_subscription()
    logger.info("Alert WebSocket Pub/Sub subscription stopped")
    
    # Stop WebSocket ping task
    await websocket_manager.stop_ping_task()
    
    # Disconnect from Redis
    await redis_manager.disconnect()
    logger.info("Disconnected from Redis")
    
    # Shutdown log buffer (do this last to capture shutdown logs)
    if settings.log_buffer_enabled:
        shutdown_log_buffer()
        logger.info("Log buffer shutdown")
    
    logger.info("Odyssey Server shutdown complete")