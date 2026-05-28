"""
Main API router for Odyssey Server.
Combines all sub-routers into a single router for the application.
"""

from fastapi import APIRouter

# Import all sub-routers
from app.api.sensors.router import router as sensors_router
from app.api.system.router import router as system_router
from app.api.metrics.router import router as metrics_router
from app.api.websocket.router import router as websocket_router
from app.api.devtools.router import router as devtools_router
from app.api.active_mission.router import router as active_mission_router
from app.api.health_checks.router import router as health_checks_router
from app.api.admin.bootstrap_router import router as bootstrap_router
from app.api.admin.admin_router import router as admin_router
from app.api.alerts.router import router as alerts_router
from app.api.data_management.router import router as data_management_router
from app.api.dashboard.router import router as dashboard_router


# Create the main API router
api_router = APIRouter()

# Include all sub-routers
api_router.include_router(system_router)
api_router.include_router(sensors_router)
api_router.include_router(metrics_router)
api_router.include_router(websocket_router)
api_router.include_router(devtools_router)
api_router.include_router(active_mission_router)
api_router.include_router(health_checks_router)
api_router.include_router(bootstrap_router)
api_router.include_router(admin_router)
api_router.include_router(alerts_router)
api_router.include_router(data_management_router)
api_router.include_router(dashboard_router)
