"""
Data Management API router for Odyssey Server.
Provides endpoints for InfluxDB status, archiving, and database reset.
"""

import logging
from datetime import datetime
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException, Depends, Query
from fastapi.responses import FileResponse, StreamingResponse

from shared.models import ManagerJWTPayload
from shared.core.redis_manager import RedisManager
from app.core.config import settings
from app.core.dependencies import get_redis_manager
from app.api.admin.dependencies import verify_manager_jwt

from .models import (
    DataManagementResponse, DataManagementErrorCodes,
    ArchiveRequest, ArchiveTaskStatus,
    ResetConfirmRequest,
)
from .service import InfluxDBService, ArchiveService

logger = logging.getLogger(__name__)

# Create router
router = APIRouter(prefix="/data-management", tags=["data-management"])

# Global service instances (initialized on first use)
_influxdb_service: Optional[InfluxDBService] = None
_archive_service: Optional[ArchiveService] = None


def get_influxdb_service() -> InfluxDBService:
    """Get or create InfluxDB service instance."""
    global _influxdb_service
    if _influxdb_service is None:
        _influxdb_service = InfluxDBService(
            influxdb_url=settings.influxdb_url,
            influxdb_token=settings.influxdb_token,
            influxdb_org=settings.influxdb_org,
            influxdb_bucket=settings.influxdb_bucket
        )
    return _influxdb_service


async def get_archive_service(
    redis_manager: RedisManager = Depends(get_redis_manager)
) -> ArchiveService:
    """Get or create Archive service instance."""
    global _archive_service
    if _archive_service is None:
        influxdb_service = get_influxdb_service()
        _archive_service = ArchiveService(
            redis_manager=redis_manager,
            influxdb_service=influxdb_service,
            archive_path=settings.archive_path
        )
    return _archive_service


# =============================================================================
# InfluxDB Status Endpoints
# =============================================================================

@router.get("/influxdb/status")
async def get_influxdb_status(
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> DataManagementResponse:
    """
    Get comprehensive InfluxDB status including connection status, 
    data summary, and retention policy.

    **Returns:**
    - Connection status (connected/disconnected/error)
    - Health status
    - InfluxDB version
    - Organization and bucket info
    - Data summary (oldest/newest records, record count, measurements)
    - Retention policy details
    """
    try:
        influxdb_service = get_influxdb_service()
        status = await influxdb_service.get_status()

        logger.info(f"InfluxDB status requested by {current_manager.iss}")

        return DataManagementResponse(
            success=True,
            data=status.model_dump(),
            timestamp=datetime.utcnow()
        )
    except Exception as e:
        logger.error(f"Failed to get InfluxDB status: {e}")
        return DataManagementResponse(
            success=False,
            error={
                "code": DataManagementErrorCodes.INFLUXDB_CONNECTION_ERROR,
                "message": "Failed to get InfluxDB status",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


@router.get("/influxdb/measurements")
async def get_measurements(
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> DataManagementResponse:
    """
    Get detailed information about all measurements in the database.

    **Returns:**
    For each measurement:
    - Name
    - Record count
    - Oldest and newest timestamps
    - Field keys
    - Tag keys
    """
    try:
        influxdb_service = get_influxdb_service()
        measurements = await influxdb_service.get_measurements()

        logger.info(
            f"Measurements list requested by {current_manager.iss}: {measurements.total_count} measurements")

        return DataManagementResponse(
            success=True,
            data=measurements.model_dump(),
            timestamp=datetime.utcnow()
        )
    except Exception as e:
        logger.error(f"Failed to get measurements: {e}")
        return DataManagementResponse(
            success=False,
            error={
                "code": DataManagementErrorCodes.INFLUXDB_QUERY_ERROR,
                "message": "Failed to get measurements",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


# =============================================================================
# Archive Task Endpoints
# =============================================================================

@router.post("/archives")
async def create_archive(
    request: ArchiveRequest,
    archive_service: ArchiveService = Depends(get_archive_service),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> DataManagementResponse:
    """
    Create a new archive task. The archiving process runs in the background.

    **Request Body:**
    - `archive_name`: Name for the archive file
    - `compression`: Compression type (gzip or zip)
    - `include_measurements`: List of measurements to include (null for all)
    - `time_range`: Optional time range filter (start/stop)

    **Returns:**
    - Task ID for tracking progress
    - Status URL for checking task status
    """
    try:
        task = await archive_service.create_archive_task(request)

        logger.info(
            f"Archive task {task.task_id} created by {current_manager.iss}")

        return DataManagementResponse(
            success=True,
            data={
                "task_id": task.task_id,
                "status": task.status.value,
                "message": "Archive task queued successfully",
                "status_url": f"/data-management/archives/tasks/{task.task_id}"
            },
            timestamp=datetime.utcnow()
        )
    except Exception as e:
        logger.error(f"Failed to create archive task: {e}")
        return DataManagementResponse(
            success=False,
            error={
                "code": DataManagementErrorCodes.ARCHIVE_CREATION_FAILED,
                "message": "Failed to create archive task",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


@router.get("/archives/tasks")
async def list_archive_tasks(
    status: Optional[ArchiveTaskStatus] = Query(
        None, description="Filter by task status"),
    limit: int = Query(
        50, ge=1, le=200, description="Maximum number of tasks to return"),
    include_completed: bool = Query(
        True, description="Include completed tasks"),
    archive_service: ArchiveService = Depends(get_archive_service),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> DataManagementResponse:
    """
    List all archive tasks with optional filtering.

    **Query Parameters:**
    - `status`: Filter by task status (pending, in_progress, completed, failed, cancelled)
    - `limit`: Maximum tasks to return (1-200)
    - `include_completed`: Whether to include completed tasks

    **Returns:**
    - List of tasks with summary info
    - Status summary counts
    """
    try:
        task_list = await archive_service.list_tasks(
            status_filter=status,
            limit=limit,
            include_completed=include_completed
        )

        return DataManagementResponse(
            success=True,
            data=task_list.model_dump(),
            timestamp=datetime.utcnow()
        )
    except Exception as e:
        logger.error(f"Failed to list archive tasks: {e}")
        return DataManagementResponse(
            success=False,
            error={
                "code": DataManagementErrorCodes.INTERNAL_ERROR,
                "message": "Failed to list archive tasks",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


@router.get("/archives/tasks/{task_id}")
async def get_archive_task(
    task_id: str,
    archive_service: ArchiveService = Depends(get_archive_service),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> DataManagementResponse:
    """
    Get detailed status of a specific archive task.

    **Returns:**
    - Task ID and name
    - Current status
    - Progress percentage
    - Current step description
    - Start/completion times
    - Error message (if failed)
    - Archive result (if completed)
    """
    try:
        task = await archive_service.get_task(task_id)

        if not task:
            return DataManagementResponse(
                success=False,
                error={
                    "code": DataManagementErrorCodes.ARCHIVE_TASK_NOT_FOUND,
                    "message": f"Archive task '{task_id}' not found"
                },
                timestamp=datetime.utcnow()
            )

        return DataManagementResponse(
            success=True,
            data=task.model_dump(),
            timestamp=datetime.utcnow()
        )
    except Exception as e:
        logger.error(f"Failed to get archive task {task_id}: {e}")
        return DataManagementResponse(
            success=False,
            error={
                "code": DataManagementErrorCodes.INTERNAL_ERROR,
                "message": "Failed to get archive task",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


@router.post("/archives/tasks/{task_id}/cancel")
async def cancel_archive_task(
    task_id: str,
    archive_service: ArchiveService = Depends(get_archive_service),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> DataManagementResponse:
    """
    Cancel a running archive task.

    Only tasks in pending, in_progress, or compressing status can be cancelled.
    """
    try:
        success = await archive_service.cancel_task(task_id)

        if not success:
            task = await archive_service.get_task(task_id)
            if not task:
                return DataManagementResponse(
                    success=False,
                    error={
                        "code": DataManagementErrorCodes.ARCHIVE_TASK_NOT_FOUND,
                        "message": f"Archive task '{task_id}' not found"
                    },
                    timestamp=datetime.utcnow()
                )
            else:
                return DataManagementResponse(
                    success=False,
                    error={
                        "code": DataManagementErrorCodes.OPERATION_CANCELLED,
                        "message": f"Task cannot be cancelled (status: {task.status.value})"
                    },
                    timestamp=datetime.utcnow()
                )

        logger.info(
            f"Archive task {task_id} cancelled by {current_manager.iss}")

        return DataManagementResponse(
            success=True,
            data={
                "task_id": task_id,
                "status": "cancelled",
                "message": "Archive task cancelled successfully"
            },
            timestamp=datetime.utcnow()
        )
    except Exception as e:
        logger.error(f"Failed to cancel archive task {task_id}: {e}")
        return DataManagementResponse(
            success=False,
            error={
                "code": DataManagementErrorCodes.INTERNAL_ERROR,
                "message": "Failed to cancel archive task",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


# =============================================================================
# Completed Archives Endpoints
# =============================================================================

@router.get("/archives")
async def list_archives(
    limit: int = Query(
        50, ge=1, le=200, description="Maximum number of archives to return"),
    archive_service: ArchiveService = Depends(get_archive_service),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> DataManagementResponse:
    """
    List all completed archives available for download.
    """
    try:
        archives = await archive_service.list_archives(limit=limit)

        return DataManagementResponse(
            success=True,
            data=archives.model_dump(),
            timestamp=datetime.utcnow()
        )
    except Exception as e:
        logger.error(f"Failed to list archives: {e}")
        return DataManagementResponse(
            success=False,
            error={
                "code": DataManagementErrorCodes.INTERNAL_ERROR,
                "message": "Failed to list archives",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


@router.get("/archives/{archive_id}")
async def get_archive(
    archive_id: str,
    archive_service: ArchiveService = Depends(get_archive_service),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> DataManagementResponse:
    """
    Get detailed information about a specific archive.
    """
    try:
        archive = await archive_service.get_archive(archive_id)

        if not archive:
            return DataManagementResponse(
                success=False,
                error={
                    "code": DataManagementErrorCodes.ARCHIVE_NOT_FOUND,
                    "message": f"Archive '{archive_id}' not found"
                },
                timestamp=datetime.utcnow()
            )

        return DataManagementResponse(
            success=True,
            data=archive.model_dump(),
            timestamp=datetime.utcnow()
        )
    except Exception as e:
        logger.error(f"Failed to get archive {archive_id}: {e}")
        return DataManagementResponse(
            success=False,
            error={
                "code": DataManagementErrorCodes.INTERNAL_ERROR,
                "message": "Failed to get archive",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


@router.get("/archives/{archive_id}/download")
async def download_archive(
    archive_id: str,
    archive_service: ArchiveService = Depends(get_archive_service),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
):
    """
    Download an archive file.

    Returns the archive file as a streaming download.
    """
    try:
        archive = await archive_service.get_archive(archive_id)

        if not archive:
            raise HTTPException(
                status_code=404,
                detail=f"Archive '{archive_id}' not found"
            )

        file_path = Path(archive.file_path)
        if not file_path.exists():
            raise HTTPException(
                status_code=404,
                detail=f"Archive file not found on disk"
            )

        logger.info(
            f"Archive {archive_id} downloaded by {current_manager.iss}")

        # Determine content type based on file extension
        if archive.file_path.endswith('.tar.gz'):
            media_type = "application/gzip"
        elif archive.file_path.endswith('.zip'):
            media_type = "application/zip"
        else:
            media_type = "application/octet-stream"

        return FileResponse(
            path=file_path,
            filename=file_path.name,
            media_type=media_type
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to download archive {archive_id}: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to download archive: {str(e)}"
        )


@router.delete("/archives/{archive_id}")
async def delete_archive(
    archive_id: str,
    archive_service: ArchiveService = Depends(get_archive_service),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> DataManagementResponse:
    """
    Delete an archive file and its metadata.
    """
    try:
        success = await archive_service.delete_archive(archive_id)

        if not success:
            return DataManagementResponse(
                success=False,
                error={
                    "code": DataManagementErrorCodes.ARCHIVE_NOT_FOUND,
                    "message": f"Archive '{archive_id}' not found"
                },
                timestamp=datetime.utcnow()
            )

        logger.info(f"Archive {archive_id} deleted by {current_manager.iss}")

        return DataManagementResponse(
            success=True,
            data={
                "message": f"Archive '{archive_id}' deleted successfully"
            },
            timestamp=datetime.utcnow()
        )
    except Exception as e:
        logger.error(f"Failed to delete archive {archive_id}: {e}")
        return DataManagementResponse(
            success=False,
            error={
                "code": DataManagementErrorCodes.INTERNAL_ERROR,
                "message": "Failed to delete archive",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


# =============================================================================
# Database Reset Endpoints
# =============================================================================

@router.post("/influxdb/reset/request")
async def request_reset_token(
    archive_service: ArchiveService = Depends(get_archive_service),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> DataManagementResponse:
    """
    Request a reset token for database reset.

    This is the first step of the two-step reset confirmation process.
    The token expires after 5 minutes.

    **Returns:**
    - Reset token (required for confirmation)
    - Token expiration time
    - Warning message
    - Number of affected measurements and records
    """
    try:
        reset_request = await archive_service.request_reset_token()

        logger.warning(
            f"Database reset token requested by {current_manager.iss}")

        return DataManagementResponse(
            success=True,
            data=reset_request.model_dump(),
            timestamp=datetime.utcnow()
        )
    except Exception as e:
        logger.error(f"Failed to generate reset token: {e}")
        return DataManagementResponse(
            success=False,
            error={
                "code": DataManagementErrorCodes.INTERNAL_ERROR,
                "message": "Failed to generate reset token",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


@router.post("/influxdb/reset/confirm")
async def confirm_reset(
    request: ResetConfirmRequest,
    archive_service: ArchiveService = Depends(get_archive_service),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> DataManagementResponse:
    """
    Confirm and execute database reset.

    This is the second step of the two-step reset confirmation process.

    **Request Body:**
    - `reset_token`: Token received from the reset request endpoint
    - `confirmation_phrase`: Must be exactly "DELETE ALL DATA"

    **WARNING:** This will permanently delete ALL data from the InfluxDB bucket.
    This action cannot be undone.
    """
    try:
        result = await archive_service.confirm_reset(
            token=request.reset_token,
            confirmation_phrase=request.confirmation_phrase
        )

        logger.warning(
            f"DATABASE RESET EXECUTED by {current_manager.iss}: "
            f"deleted {result.deleted_measurements} measurements, "
            f"~{result.deleted_records_estimate} records"
        )

        return DataManagementResponse(
            success=True,
            data=result.model_dump(),
            timestamp=datetime.utcnow()
        )
    except ValueError as e:
        error_code = DataManagementErrorCodes.INVALID_RESET_TOKEN
        if "confirmation phrase" in str(e).lower():
            error_code = DataManagementErrorCodes.INVALID_CONFIRMATION_PHRASE

        logger.warning(
            f"Database reset confirmation failed for {current_manager.iss}: {e}")

        return DataManagementResponse(
            success=False,
            error={
                "code": error_code,
                "message": str(e)
            },
            timestamp=datetime.utcnow()
        )
    except Exception as e:
        logger.error(f"Database reset failed: {e}")
        return DataManagementResponse(
            success=False,
            error={
                "code": DataManagementErrorCodes.RESET_FAILED,
                "message": "Database reset failed",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )
