"""
Data Management API for InfluxDB operations.
Provides endpoints for database status, archiving, and reset operations.
"""

from .router import router

__all__ = ["router"]
