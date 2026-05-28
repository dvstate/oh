"""
Dashboard API router for Odyssey Server.
Serves the status dashboard HTML page and provides aggregated status endpoints.
"""

import logging
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import HTMLResponse, FileResponse

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))

from shared.core.redis_manager import RedisManager
from shared.utils.logging_utils import setup_logging
from app.core.config import settings
from app.core.dependencies import get_redis_manager
from .service import DashboardService, get_sensor_activity_tracker


logger = setup_logging("dashboard-router")

# Create router - no prefix since the HTML page is served at /
router = APIRouter()

# Path to static files
STATIC_DIR = Path(__file__).parent / "static"

# Service instance (lazy init)
_service: Optional[DashboardService] = None


def _get_service() -> DashboardService:
    """Get or create the dashboard service."""
    global _service
    if _service is None:
        redis_manager = get_redis_manager()
        _service = DashboardService(redis_manager)
    return _service


@router.get("/", response_class=HTMLResponse, include_in_schema=False)
async def dashboard_page():
    """
    Serve the status dashboard HTML page.
    This is the main landing page of the Odyssey Server.
    """
    index_path = STATIC_DIR / "index.html"
    if index_path.exists():
        return FileResponse(index_path, media_type="text/html")
    return HTMLResponse(
        "<h1>Odyssey Server</h1>"
        "<p>Dashboard static files not found. Check the installation.</p>"
        '<p><a href="/docs">API Documentation</a></p>',
        status_code=200,
    )


@router.get("/dashboard/queue", response_class=HTMLResponse, include_in_schema=False)
async def queue_page():
    """
    Serve the queue inspection HTML page.
    Provides a web-based interface for viewing and managing the
    sensor data queue (sensor_data_queue in Redis).
    """
    queue_path = STATIC_DIR / "queue.html"
    if queue_path.exists():
        return FileResponse(queue_path, media_type="text/html")
    return HTMLResponse(
        "<h1>Queue Inspector</h1>"
        "<p>Queue inspector static files not found.</p>"
        '<p><a href="/">Back to Dashboard</a></p>',
        status_code=200,
    )


@router.get("/dashboard/health-checks", response_class=HTMLResponse, include_in_schema=False)
async def health_checks_page():
    """
    Serve the health check inspector HTML page.
    Provides a web-based interface for viewing health check definitions,
    execution status, and detailed rule evaluation results.
    """
    hc_path = STATIC_DIR / "health-checks.html"
    if hc_path.exists():
        return FileResponse(hc_path, media_type="text/html")
    return HTMLResponse(
        "<h1>Health Check Inspector</h1>"
        "<p>Health check inspector static files not found.</p>"
        '<p><a href="/">Back to Dashboard</a></p>',
        status_code=200,
    )


@router.get("/dashboard/logs", response_class=HTMLResponse, include_in_schema=False)
async def logs_page():
    """
    Serve the log viewer HTML page.
    Provides a web-based interface for browsing server logs
    with filtering, searching, and grouping by logger name.
    """
    logs_path = STATIC_DIR / "logs.html"
    if logs_path.exists():
        return FileResponse(logs_path, media_type="text/html")
    return HTMLResponse(
        "<h1>Log Viewer</h1>"
        "<p>Log viewer static files not found.</p>"
        '<p><a href="/">Back to Dashboard</a></p>',
        status_code=200,
    )


@router.get("/dashboard/static/{filename}", include_in_schema=False)
async def dashboard_static(filename: str):
    """Serve dashboard static files (JS, CSS)."""
    file_path = STATIC_DIR / filename
    if not file_path.exists() or not file_path.is_file():
        raise HTTPException(status_code=404, detail="File not found")

    # Determine content type
    suffix = file_path.suffix.lower()
    content_types = {
        ".js": "application/javascript",
        ".css": "text/css",
        ".png": "image/png",
        ".svg": "image/svg+xml",
        ".ico": "image/x-icon",
    }
    content_type = content_types.get(suffix, "application/octet-stream")
    return FileResponse(file_path, media_type=content_type)


@router.get("/dashboard/status", tags=["Dashboard"])
async def get_dashboard_status():
    """
    Get aggregated system status for the dashboard.

    Returns a consolidated view of:
    - Server identity, version, and uptime
    - Stack health (Redis, InfluxDB, Odyssey Server)
    - Performance metrics (processing time, network latency)
    - Sensor data pipeline status (queue depth)
    - Active missions with health check and alert counts
    - Alert summary by severity
    - WebSocket subscriber connections
    - Sensor activity summary
    - Configuration overview
    - Log buffer summary
    - Resource usage (memory, CPU)
    """
    service = _get_service()
    return await service.get_aggregated_status()


@router.get("/dashboard/sensors", tags=["Dashboard"])
async def get_recent_sensors(
    limit: int = Query(50, ge=1, le=200, description="Maximum sensors to return")
):
    """
    Get recently active sensors.

    Returns a list of sensors that have recently published data,
    ordered by most recently seen first. Includes:
    - Sensor ID
    - First and last seen timestamps
    - Total data point count
    - Publisher ID (if authenticated)
    """
    tracker = get_sensor_activity_tracker()
    sensors = tracker.get_recent_sensors(limit=limit)
    summary = tracker.get_summary()
    return {
        "sensors": sensors,
        "summary": summary,
    }


@router.get("/dashboard/queue/data", tags=["Dashboard"])
async def get_queue_data(
    offset: int = Query(0, ge=0, description="Starting position (0 = newest)"),
    count: int = Query(50, ge=1, le=200, description="Number of items to return"),
):
    """
    Inspect the sensor data queue (sensor_data_queue in Redis).

    Returns queue length, the oldest item, and a paginated window of
    queued items **without** removing them. Useful for diagnosing
    why queue depth is growing.

    Items are ordered newest-first (position 0 = most recently pushed).
    """
    service = _get_service()
    return await service.get_queue_inspection_data(offset=offset, count=count)


@router.post("/dashboard/queue/clear", tags=["Dashboard"])
async def clear_queue():
    """
    Clear the entire sensor data queue.

    **Destructive** — all queued sensor data points are permanently removed.
    Returns the number of items that were cleared.
    """
    service = _get_service()
    return await service.clear_queue()


@router.get("/dashboard/health-checks/data", tags=["Dashboard"])
async def get_health_checks_data():
    """
    Get detailed health check inspection data.

    Returns all active missions with their health check definitions
    merged with computed results. For each health check shows:
    - Definition info (name, description, rules, sensor dependencies)
    - Execution status (scored/not scored, current status)
    - Last scored timestamp and sensor data timestamp
    - Detailed rule evaluation results with actual sensor values
    """
    service = _get_service()
    return await service.get_health_checks_inspection_data()
