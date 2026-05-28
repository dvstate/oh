"""
Alerts API module for Odyssey Server.
Provides endpoints for managing alert acknowledgments and retrieving active alerts.
"""

from .router import router
from .service import AlertsService

__all__ = ["router", "AlertsService"]
