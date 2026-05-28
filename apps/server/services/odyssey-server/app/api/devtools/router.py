"""
Devtools API router for Odyssey Server.
Provides developer-focused debugging and inspection endpoints.
"""

import logging
import os
import platform
import psutil
import sys
from datetime import datetime
from typing import Optional, Dict, Any
from fastapi import APIRouter, HTTPException, Depends, Query

from app.core.config import settings
from app.core.dependencies import get_redis_manager, get_bootstrap_service, get_server_version, get_manager_manager
from shared.core.redis_manager import RedisManager
from shared.auth.manager_manager import ManagerManager
from shared.utils.log_buffer import get_log_buffer_handler
from .services import DevtoolsService


logger = logging.getLogger(__name__)

# Create router
router = APIRouter(prefix="/devtools", tags=["devtools"])


def get_devtools_service(redis_manager: RedisManager = Depends(get_redis_manager)) -> DevtoolsService:
    """Dependency to get DevtoolsService instance."""
    return DevtoolsService(redis_manager)


def check_devtools_enabled():
    """Check if devtools are enabled via environment configuration."""
    devtools_enabled = getattr(
        settings, 'devtools_enabled', True)  # Default to True for development
    if not devtools_enabled:
        raise HTTPException(
            status_code=404,
            detail="Devtools endpoints are disabled in this environment"
        )


@router.get("/redis/dump")
async def get_redis_dump(
    devtools_service: DevtoolsService = Depends(get_devtools_service)
):
    """
    Get complete Redis data dump with structured organization.

    Returns all Redis data organized by type and pattern for debugging purposes.
    This endpoint provides comprehensive visibility into the Redis data layer.

    **Warning**: This endpoint can return large amounts of data and should only be used in development.
    """
    check_devtools_enabled()

    try:
        dump_data = await devtools_service.get_redis_dump()
        return dump_data
    except Exception as e:
        logger.error(f"Failed to get Redis dump: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to get Redis dump: {str(e)}")


@router.get("/redis/keys")
async def get_redis_keys(
    pattern: str = Query(
        "*", description="Redis key pattern to match (e.g., 'health_check:*')"),
    limit: int = Query(100, ge=1, le=1000,
                       description="Maximum number of keys to return"),
    offset: int = Query(
        0, ge=0, description="Number of keys to skip for pagination"),
    devtools_service: DevtoolsService = Depends(get_devtools_service)
):
    """
    Get Redis keys with metadata and optional filtering.

    Provides detailed information about Redis keys including:
    - Key type and size
    - TTL (time to live) information
    - Pattern analysis
    - Pagination support

    **Query Parameters:**
    - `pattern`: Redis key pattern (default: "*" for all keys)
    - `limit`: Maximum keys to return (1-1000, default: 100)
    - `offset`: Pagination offset (default: 0)

    **Examples:**
    - `/devtools/redis/keys` - Get first 100 keys
    - `/devtools/redis/keys?pattern=health_check:*` - Get health check keys only
    - `/devtools/redis/keys?limit=50&offset=100` - Get keys 101-150
    """
    check_devtools_enabled()

    try:
        keys_data = await devtools_service.get_redis_keys(pattern=pattern, limit=limit, offset=offset)
        return keys_data
    except Exception as e:
        logger.error(f"Failed to get Redis keys: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to get Redis keys: {str(e)}")


@router.get("/redis/queue-status")
async def get_queue_status(
    devtools_service: DevtoolsService = Depends(get_devtools_service)
):
    """
    Get sensor data queue status and processing metrics.

    Provides comprehensive information about the sensor data processing queue:
    - Current queue length
    - Processing rate estimates
    - Queue health indicators
    - Age of oldest queued item
    - Performance warnings

    This endpoint is essential for monitoring system performance and identifying
    processing bottlenecks in the sensor data pipeline.
    """
    check_devtools_enabled()

    try:
        queue_status = await devtools_service.get_queue_status()
        return queue_status
    except Exception as e:
        logger.error(f"Failed to get queue status: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to get queue status: {str(e)}")


@router.get("/redis/health-checks")
async def get_health_checks(
    group_id: Optional[str] = Query(
        None, description="Filter by health check group ID"),
    devtools_service: DevtoolsService = Depends(get_devtools_service)
):
    """
    Get all cached health check results with optional group filtering.

    Provides comprehensive view of all health check data stored in Redis:
    - Individual health check results with timestamps
    - Health check grouping and organization
    - Summary statistics (healthy/warning/critical counts)
    - Age information for each health check
    - Group-based filtering

    **Query Parameters:**
    - `group_id`: Optional filter to show only health checks from specific group

    **Examples:**
    - `/devtools/redis/health-checks` - Get all health checks
    - `/devtools/redis/health-checks?group_id=engine` - Get engine group health checks only
    """
    check_devtools_enabled()

    try:
        health_checks = await devtools_service.get_health_checks(group_id=group_id)
        return health_checks
    except Exception as e:
        logger.error(f"Failed to get health checks: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to get health checks: {str(e)}")


@router.get("/info")
async def get_system_config(
    redis_manager: RedisManager = Depends(get_redis_manager),
    bootstrap_service=Depends(get_bootstrap_service),
    manager_manager: ManagerManager = Depends(get_manager_manager)
):
    """
    Get comprehensive system configuration and status information.

    Returns detailed information about the currently running server including:
    - System information (uptime, Python version, platform, architecture)
    - Memory usage and performance metrics
    - Configuration settings and environment variables
    - Bootstrap mode status and troubleshooting info
    - Service health and connectivity status
    - Security configuration details
    - **Loaded managers**: Shows which managers are actually loaded in memory
      (vs what's currently in the managers.json file). Includes mismatch detection.

    The `loaded_managers` section is particularly useful for debugging authentication
    issues. It shows what the server actually loaded at startup, not just what's
    in the config file. If the file has been modified after startup, a mismatch
    warning will be displayed.

    This endpoint is essential for troubleshooting and system monitoring.
    """
    check_devtools_enabled()

    try:
        # Get current time and calculate uptime
        current_time = datetime.utcnow()

        # System Information
        system_info = {
            "current_time": current_time.isoformat() + "Z",
            "uptime_seconds": int((current_time - bootstrap_service.startup_time).total_seconds()),
            "startup_time": bootstrap_service.startup_time.isoformat() + "Z",
            "python_version": sys.version,
            "python_version_info": {
                "major": sys.version_info.major,
                "minor": sys.version_info.minor,
                "micro": sys.version_info.micro
            },
            "platform": {
                "system": platform.system(),
                "release": platform.release(),
                "version": platform.version(),
                "machine": platform.machine(),
                "processor": platform.processor(),
                "architecture": platform.architecture()[0]
            }
        }

        # Memory and Performance
        try:
            process = psutil.Process()
            memory_info = process.memory_info()
            cpu_percent = process.cpu_percent()

            performance_info = {
                "memory_usage": {
                    "rss_bytes": memory_info.rss,
                    "rss_mb": round(memory_info.rss / 1024 / 1024, 2),
                    "vms_bytes": memory_info.vms,
                    "vms_mb": round(memory_info.vms / 1024 / 1024, 2)
                },
                "cpu_percent": cpu_percent,
                "process_id": os.getpid(),
                "thread_count": process.num_threads()
            }

            # System memory info
            system_memory = psutil.virtual_memory()
            performance_info["system_memory"] = {
                "total_gb": round(system_memory.total / 1024 / 1024 / 1024, 2),
                "available_gb": round(system_memory.available / 1024 / 1024 / 1024, 2),
                "used_percent": system_memory.percent
            }
        except Exception as e:
            performance_info = {
                "error": f"Could not gather performance info: {str(e)}"}

        # Server Configuration
        server_config = {
            "host": settings.server_host,
            "port": settings.server_port,
            "log_level": settings.log_level,
            "max_websocket_connections": settings.max_websocket_connections,
            "ping_interval_seconds": settings.ping_interval_seconds
        }

        # Bootstrap Configuration and Status
        bootstrap_status = bootstrap_service.get_bootstrap_status()
        bootstrap_config = {
            "enabled": settings.bootstrap_enabled,
            "token_configured": bool(settings.admin_bootstrap_token),
            "timeout_hours": settings.bootstrap_timeout_hours,
            "managers_config_file": settings.managers_config_file,
            "managers_file_exists": os.path.exists(settings.managers_config_file),
            "status": bootstrap_status
        }

        # Security Configuration
        security_config = {
            "publisher_security_enabled": settings.publisher_security_enabled,
            "publisher_config_file": settings.publisher_config_file,
            "publisher_file_exists": os.path.exists(settings.publisher_config_file),
            "jwt_cache_ttl_seconds": settings.jwt_cache_ttl_seconds,
            "jwt_max_age_seconds": settings.jwt_max_age_seconds,
            "cors_allow_origins": settings.cors_allow_origins,
            "cors_allow_credentials": settings.cors_allow_credentials
        }

        # Environment Variables (with sensitive values masked)
        sensitive_keys = ['password', 'secret', 'key', 'auth']
        env_vars = {}
        for key, value in os.environ.items():
            if any(sensitive in key.lower() for sensitive in sensitive_keys):
                env_vars[key] = "***MASKED***" if value else ""
            else:
                env_vars[key] = value

        # Redis Status
        redis_status = {
            "url": settings.redis_url.replace("redis://", "redis://***:***@") if "://" in settings.redis_url else settings.redis_url,
            "connected": False,
            "error": None
        }

        try:
            # Test Redis connection
            await redis_manager.ping()
            redis_status["connected"] = True

            # Get Redis info if available
            try:
                redis_info = await redis_manager.redis.info()
                redis_status["server_info"] = {
                    "version": redis_info.get("redis_version", "unknown"),
                    "mode": redis_info.get("redis_mode", "unknown"),
                    "connected_clients": redis_info.get("connected_clients", 0),
                    "used_memory_human": redis_info.get("used_memory_human", "unknown"),
                    "uptime_in_seconds": redis_info.get("uptime_in_seconds", 0)
                }
            except Exception as info_error:
                redis_status["info_error"] = f"Could not get Redis info: {str(info_error)}"
        except Exception as e:
            redis_status["error"] = str(e)

        # Configuration Files Status
        config_files = {
            "managers_config": {
                "path": settings.managers_config_file,
                "exists": os.path.exists(settings.managers_config_file),
                "readable": False,
                "manager_count": 0,
                "data": None
            },
            "publishers_config": {
                "path": settings.publisher_config_file,
                "exists": os.path.exists(settings.publisher_config_file),
                "readable": False,
                "publisher_count": 0
            }
        }

        # Check managers config
        try:
            if config_files["managers_config"]["exists"]:
                with open(settings.managers_config_file, 'r') as f:
                    import json
                    managers = json.load(f)
                    config_files["managers_config"]["readable"] = True
                    config_files["managers_config"]["manager_count"] = len(
                        managers)
                    config_files["managers_config"]["data"] = managers
        except Exception as e:
            config_files["managers_config"]["error"] = str(e)

        # Check publishers config
        try:
            if config_files["publishers_config"]["exists"]:
                with open(settings.publisher_config_file, 'r') as f:
                    import json
                    publishers = json.load(f)
                    config_files["publishers_config"]["readable"] = True
                    config_files["publishers_config"]["publisher_count"] = len(
                        publishers)
        except Exception as e:
            config_files["publishers_config"]["error"] = str(e)

        # Devtools Configuration
        devtools_config = {
            "enabled": settings.devtools_enabled,
            "available_endpoints": [
                "/devtools/config",
                "/devtools/status",
                "/devtools/redis/dump",
                "/devtools/redis/keys",
                "/devtools/redis/queue-status",
                "/devtools/redis/health-checks"
            ]
        }

        # Loaded Managers (what the system actually loaded at startup)
        # This is different from config_files which shows the current file contents
        loaded_managers_info = {
            "cache_loaded": manager_manager.cache_loaded,
            "count": len(manager_manager.managers_cache),
            "managers": []
        }

        # Get the loaded manager IDs from memory cache
        loaded_manager_ids = set(manager_manager.managers_cache.keys())

        # Get the file manager IDs for comparison
        file_manager_ids = set()
        if config_files["managers_config"]["data"]:
            for mgr in config_files["managers_config"]["data"]:
                if isinstance(mgr, dict) and "id" in mgr:
                    file_manager_ids.add(mgr["id"])

        # Build the loaded managers list (without sensitive publicKey data)
        for manager_id, manager_config in manager_manager.managers_cache.items():
            manager_info = {
                "id": manager_config.id,
                "name": manager_config.name,
                "description": manager_config.description,
                "has_public_key": bool(manager_config.publicKey),
            }
            # Include timestamps if available
            if hasattr(manager_config, 'createdAt') and manager_config.createdAt:
                manager_info["createdAt"] = manager_config.createdAt
            if hasattr(manager_config, 'updatedAt') and manager_config.updatedAt:
                manager_info["updatedAt"] = manager_config.updatedAt

            loaded_managers_info["managers"].append(manager_info)

        # Check for mismatches between file and loaded cache
        loaded_managers_info["file_vs_loaded_comparison"] = {
            "file_manager_ids": list(file_manager_ids),
            "loaded_manager_ids": list(loaded_manager_ids),
            "in_file_not_loaded": list(file_manager_ids - loaded_manager_ids),
            "in_loaded_not_in_file": list(loaded_manager_ids - file_manager_ids),
            "mismatch_detected": file_manager_ids != loaded_manager_ids
        }

        # Add a warning message if there's a mismatch
        if loaded_managers_info["file_vs_loaded_comparison"]["mismatch_detected"]:
            loaded_managers_info["warning"] = (
                "MISMATCH DETECTED: The managers.json file content differs from what was "
                "loaded at startup. Restart the server to load the new configuration."
            )

        return {
            "timestamp": current_time.isoformat() + "Z",
            "odyssey_health_server_version": get_server_version(),
            "system": system_info,
            "performance": performance_info,
            "server": server_config,
            "bootstrap": bootstrap_config,
            "security": security_config,
            "redis": redis_status,
            "config_files": config_files,
            "loaded_managers": loaded_managers_info,
            "devtools": devtools_config,
            "environment_variables": env_vars
        }

    except Exception as e:
        logger.error(f"Failed to get system config: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to get system config: {str(e)}")


@router.get("/redis/auth-cache")
async def get_cache_status():
    """
    Debug endpoint to inspect current authentication cache status.
    Shows Redis cache keys and memory cache state for manager authentication.

    Returns detailed information about:
    - Memory cache state (loaded managers)
    - Redis cache keys for manager configs
    - JWT verification cache entries
    - Manager index status

    This endpoint is essential for debugging authentication issues after bootstrap.
    """
    check_devtools_enabled()

    try:
        # Import here to avoid circular imports
        from app.core.dependencies import get_manager_manager

        manager_manager = get_manager_manager()
        if not manager_manager:
            raise HTTPException(
                status_code=500,
                detail="Manager manager not available for cache inspection"
            )

        cache_status = {
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "memory_cache": {
                "loaded": manager_manager.cache_loaded,
                "manager_count": len(manager_manager.managers_cache),
                "manager_ids": list(manager_manager.managers_cache.keys())
            },
            "redis_cache": {
                "available": manager_manager.redis_manager.redis_client is not None
            }
        }

        # Get Redis cache information if available
        if manager_manager.redis_manager.redis_client:
            try:
                redis_client = manager_manager.redis_manager.redis_client

                # Get manager config cache keys
                manager_keys = await redis_client.keys("manager_config:*")
                cache_status["redis_cache"]["manager_config_keys"] = [
                    key.decode() if isinstance(key, bytes) else key for key in manager_keys
                ]

                # Get JWT verification cache keys
                jwt_keys = await redis_client.keys("manager_jwt_verification:*")
                cache_status["redis_cache"]["jwt_verification_keys"] = [
                    key.decode() if isinstance(key, bytes) else key for key in jwt_keys
                ]

                # Check manager index
                manager_index = await redis_client.get("manager_index")
                if manager_index:
                    import json
                    cache_status["redis_cache"]["manager_index"] = json.loads(
                        manager_index)
                else:
                    cache_status["redis_cache"]["manager_index"] = None

                cache_status["redis_cache"]["total_keys"] = len(
                    manager_keys) + len(jwt_keys) + (1 if manager_index else 0)

                # Get TTL information for some keys
                cache_status["redis_cache"]["key_ttls"] = {}
                # Sample first 3 of each type
                for key in (manager_keys[:3] + jwt_keys[:3]):
                    key_str = key.decode() if isinstance(key, bytes) else key
                    ttl = await redis_client.ttl(key_str)
                    cache_status["redis_cache"]["key_ttls"][key_str] = ttl

            except Exception as e:
                cache_status["redis_cache"]["error"] = str(e)

        logger.info("Cache status requested via devtools")
        return cache_status

    except Exception as e:
        logger.error(f"Error getting cache status: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to get cache status: {str(e)}")


@router.post("/redis/clear-auth-cache")
async def clear_cache():
    """
    Debug endpoint to manually clear all authentication caches.
    Clears both memory and Redis caches for manager configurations and JWT verification.

    This endpoint is useful for:
    - Debugging authentication issues after bootstrap
    - Forcing fresh reload of manager configurations
    - Clearing stale JWT verification cache entries

    **Warning**: This will clear all cached authentication data and may cause
    temporary performance impact as caches are rebuilt.
    """
    check_devtools_enabled()

    try:
        # Import here to avoid circular imports
        from app.core.dependencies import get_manager_manager

        manager_manager = get_manager_manager()
        if not manager_manager:
            raise HTTPException(
                status_code=500,
                detail="Manager manager not available for cache clearing"
            )

        # Clear all caches
        await manager_manager._clear_manager_cache()

        logger.info("All authentication caches manually cleared via devtools")

        return {
            "success": True,
            "message": "All authentication caches cleared successfully",
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "cleared": [
                "memory_cache",
                "redis_manager_configs",
                "redis_jwt_verification",
                "redis_manager_index"
            ]
        }

    except Exception as e:
        logger.error(f"Error clearing caches: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to clear caches: {str(e)}")


@router.get("/status")
async def get_devtools_status():
    """
    Get devtools status and configuration information.

    Returns information about devtools availability and configuration.
    Useful for checking if devtools are enabled and accessible.
    """
    try:
        devtools_enabled = getattr(settings, 'devtools_enabled', True)

        return {
            "devtools_enabled": devtools_enabled,
            "available_endpoints": [
                "/devtools/info",
                "/devtools/status",
                "/devtools/logs",
                "/devtools/logs/stats",
                "/devtools/redis/dump",
                "/devtools/redis/keys",
                "/devtools/redis/queue-status",
                "/devtools/redis/health-checks",
                "/devtools/redis/auth-cache",
                "/devtools/redis/clear-auth-cache"
            ],
            "environment": "development",  # Could be made configurable
            "redis_url": settings.redis_url.replace("redis://", "redis://***:***@") if hasattr(settings, 'redis_url') else "not configured"
        }
    except Exception as e:
        logger.error(f"Failed to get devtools status: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to get devtools status: {str(e)}")


@router.get("/logs")
async def get_logs(
    limit: int = Query(100, ge=1, le=10000,
                       description="Maximum number of log entries to return"),
    level: Optional[str] = Query(
        None, description="Filter by log level (DEBUG, INFO, WARNING, ERROR, CRITICAL)"),
    since: Optional[datetime] = Query(
        None, description="Filter for logs after this timestamp (ISO format)"),
    logger_name: Optional[str] = Query(
        None, description="Filter by logger name (substring match)"),
    search: Optional[str] = Query(
        None, description="Search in log messages (case-insensitive)")
):
    """
    Get server logs from the in-memory buffer with optional filtering.

    This endpoint retrieves log entries captured since server startup.
    Logs are stored in a circular buffer, so older entries are automatically
    dropped when the buffer is full.

    **Query Parameters:**
    - `limit`: Maximum entries to return (1-10000, default: 100)
    - `level`: Filter by exact log level (DEBUG, INFO, WARNING, ERROR, CRITICAL)
    - `since`: Filter for logs after this ISO timestamp
    - `logger_name`: Filter by logger name substring
    - `search`: Search text in log messages (case-insensitive)

    **Examples:**
    - `/devtools/logs` - Get 100 most recent logs
    - `/devtools/logs?level=ERROR` - Get recent ERROR logs only
    - `/devtools/logs?limit=500&search=sensor` - Get 500 logs containing "sensor"
    - `/devtools/logs?since=2025-01-27T08:00:00Z` - Get logs since specific time

    **Response includes:**
    - Log entries (newest first)
    - Buffer configuration and statistics
    - Total and filtered counts
    """
    check_devtools_enabled()

    try:
        handler = get_log_buffer_handler()

        if handler is None:
            raise HTTPException(
                status_code=503,
                detail="Log buffer is not enabled or not initialized"
            )

        # Get filtered logs from buffer
        logs = handler.get_logs(
            limit=limit,
            level=level,
            since=since,
            logger_name=logger_name,
            search=search
        )

        # Get stats for context
        stats = handler.get_stats()

        return {
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "buffer_config": {
                "max_size": settings.log_buffer_size,
                "min_level": settings.log_buffer_min_level,
                "enabled": settings.log_buffer_enabled
            },
            "total_in_buffer": stats["current_entries"],
            "returned_count": len(logs),
            "filters_applied": {
                "limit": limit,
                "level": level,
                "since": since.isoformat() + "Z" if since else None,
                "logger_name": logger_name,
                "search": search
            },
            "logs": [log.to_dict() for log in logs]
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to get logs: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to get logs: {str(e)}")


@router.get("/logs/stats")
async def get_log_stats():
    """
    Get statistics about the log buffer.

    Returns information about the log buffer including:
    - Buffer size and current utilization
    - Total logs captured since startup
    - Counts by log level
    - Oldest and newest entry timestamps

    This endpoint is useful for monitoring logging activity and buffer health.
    """
    check_devtools_enabled()

    try:
        handler = get_log_buffer_handler()

        if handler is None:
            raise HTTPException(
                status_code=503,
                detail="Log buffer is not enabled or not initialized"
            )

        stats = handler.get_stats()

        return {
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "buffer_config": {
                "max_size": settings.log_buffer_size,
                "min_level": settings.log_buffer_min_level,
                "enabled": settings.log_buffer_enabled
            },
            "stats": stats
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to get log stats: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to get log stats: {str(e)}")


@router.delete("/logs")
async def clear_logs():
    """
    Clear all entries from the log buffer.

    This operation:
    - Removes all log entries from the buffer
    - Resets level counts
    - Does NOT affect logs already written to console/files

    **Warning**: This action cannot be undone.
    """
    check_devtools_enabled()

    try:
        handler = get_log_buffer_handler()

        if handler is None:
            raise HTTPException(
                status_code=503,
                detail="Log buffer is not enabled or not initialized"
            )

        cleared_count = handler.clear()

        logger.info(
            f"Log buffer cleared via devtools: {cleared_count} entries removed")

        return {
            "success": True,
            "message": f"Log buffer cleared successfully",
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "cleared_entries": cleared_count
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to clear logs: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to clear logs: {str(e)}")
