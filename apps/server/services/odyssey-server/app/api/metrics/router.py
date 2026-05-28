"""
Performance metrics API routes for Odyssey Server.
Provides endpoints for monitoring system performance.
"""

from fastapi import APIRouter

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))

from shared.utils import utc_now_iso
from app.utils.performance import get_performance_tracker
from app.api.websocket.manager import get_websocket_manager


router = APIRouter(tags=["Metrics"])


@router.get("/metrics")
async def get_performance_metrics():
    """
    Get current performance metrics for self-health monitoring.
    Returns metrics from the last 60 seconds.
    
    TODO: Add proper user authentication when user management system is implemented.
    """
    performance_tracker = get_performance_tracker()
    websocket_manager = get_websocket_manager()
    
    metrics = performance_tracker.get_recent_metrics(seconds=60)
    metrics["active_websocket_connections"] = websocket_manager.get_connection_count()
    metrics["timestamp"] = utc_now_iso()
    
    return metrics
