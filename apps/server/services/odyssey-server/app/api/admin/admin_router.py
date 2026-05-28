"""
Admin API router for manager and publisher configuration.
"""

from typing import List
from fastapi import APIRouter, HTTPException, Depends, status
from datetime import datetime

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))

from shared.models import ManagerJWTPayload
from shared.utils import setup_logging
from app.models.admin_models import ManagerConfig, PublisherConfig, ApiResponse, AdminErrorCodes
from app.services.admin_service import AdminService
from app.api.admin.dependencies import verify_manager_jwt, get_admin_service_dependency

router = APIRouter(prefix="/admin", tags=["admin-config"])
logger = setup_logging("admin_router")


# Manager Management Endpoints

@router.get("/managers")
async def list_managers(
    admin_service: AdminService = Depends(get_admin_service_dependency),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> ApiResponse:
    """
    List all configured managers.
    
    Returns:
        ApiResponse with list of manager configurations
    """
    try:
        managers = await admin_service.get_managers()
        
        logger.info(f"Manager list requested by {current_manager.iss}, returning {len(managers)} managers")
        
        return ApiResponse(
            success=True,
            data=[manager.dict() for manager in managers],
            timestamp=datetime.utcnow()
        )
        
    except Exception as e:
        logger.error(f"Error listing managers: {e}")
        return ApiResponse(
            success=False,
            error={
                "code": "INTERNAL_ERROR",
                "message": "Failed to list managers",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


@router.post("/managers")
async def create_manager(
    manager: ManagerConfig,
    admin_service: AdminService = Depends(get_admin_service_dependency),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> ApiResponse:
    """
    Create new manager configuration.
    
    Args:
        manager: Manager configuration to create
        
    Returns:
        ApiResponse with created manager configuration
    """
    try:
        created_manager = await admin_service.create_manager(manager)
        
        logger.info(f"Manager created by {current_manager.iss}: {created_manager.id}")
        
        return ApiResponse(
            success=True,
            data=created_manager.dict(),
            timestamp=datetime.utcnow()
        )
        
    except ValueError as e:
        if "already exists" in str(e):
            logger.warning(f"Manager creation failed - already exists: {manager.id}")
            return ApiResponse(
                success=False,
                error={
                    "code": AdminErrorCodes.MANAGER_ALREADY_EXISTS,
                    "message": f"Manager with ID '{manager.id}' already exists"
                },
                timestamp=datetime.utcnow()
            )
        else:
            logger.warning(f"Manager creation validation error: {e}")
            return ApiResponse(
                success=False,
                error={
                    "code": AdminErrorCodes.VALIDATION_ERROR,
                    "message": str(e)
                },
                timestamp=datetime.utcnow()
            )
        
    except Exception as e:
        logger.error(f"Error creating manager: {e}")
        return ApiResponse(
            success=False,
            error={
                "code": "INTERNAL_ERROR",
                "message": "Failed to create manager",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


@router.get("/managers/{manager_id}")
async def get_manager(
    manager_id: str,
    admin_service: AdminService = Depends(get_admin_service_dependency),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> ApiResponse:
    """
    Get specific manager configuration.
    
    Args:
        manager_id: ID of the manager to retrieve
        
    Returns:
        ApiResponse with manager configuration
    """
    try:
        manager = await admin_service.get_manager(manager_id)
        
        logger.info(f"Manager {manager_id} requested by {current_manager.iss}")
        
        return ApiResponse(
            success=True,
            data=manager.dict(),
            timestamp=datetime.utcnow()
        )
        
    except ValueError as e:
        logger.warning(f"Manager not found: {manager_id}")
        return ApiResponse(
            success=False,
            error={
                "code": AdminErrorCodes.MANAGER_NOT_FOUND,
                "message": f"Manager with ID '{manager_id}' not found"
            },
            timestamp=datetime.utcnow()
        )
        
    except Exception as e:
        logger.error(f"Error getting manager {manager_id}: {e}")
        return ApiResponse(
            success=False,
            error={
                "code": "INTERNAL_ERROR",
                "message": "Failed to get manager",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


@router.put("/managers/{manager_id}")
async def update_manager(
    manager_id: str,
    manager: ManagerConfig,
    admin_service: AdminService = Depends(get_admin_service_dependency),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> ApiResponse:
    """
    Update manager configuration.
    
    Args:
        manager_id: ID of the manager to update
        manager: Updated manager configuration
        
    Returns:
        ApiResponse with updated manager configuration
    """
    try:
        updated_manager = await admin_service.update_manager(manager_id, manager)
        
        logger.info(f"Manager {manager_id} updated by {current_manager.iss}")
        
        return ApiResponse(
            success=True,
            data=updated_manager.dict(),
            timestamp=datetime.utcnow()
        )
        
    except ValueError as e:
        logger.warning(f"Manager update failed: {e}")
        return ApiResponse(
            success=False,
            error={
                "code": AdminErrorCodes.MANAGER_NOT_FOUND,
                "message": f"Manager with ID '{manager_id}' not found"
            },
            timestamp=datetime.utcnow()
        )
        
    except Exception as e:
        logger.error(f"Error updating manager {manager_id}: {e}")
        return ApiResponse(
            success=False,
            error={
                "code": "INTERNAL_ERROR",
                "message": "Failed to update manager",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


@router.delete("/managers/{manager_id}")
async def delete_manager(
    manager_id: str,
    admin_service: AdminService = Depends(get_admin_service_dependency),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> ApiResponse:
    """
    Delete manager configuration.
    
    Args:
        manager_id: ID of the manager to delete
        
    Returns:
        ApiResponse with deletion confirmation
    """
    try:
        success = await admin_service.delete_manager(manager_id)
        
        if success:
            logger.info(f"Manager {manager_id} deleted by {current_manager.iss}")
            return ApiResponse(
                success=True,
                data={"message": f"Manager '{manager_id}' deleted successfully"},
                timestamp=datetime.utcnow()
            )
        else:
            logger.warning(f"Manager deletion failed - not found: {manager_id}")
            return ApiResponse(
                success=False,
                error={
                    "code": AdminErrorCodes.MANAGER_NOT_FOUND,
                    "message": f"Manager with ID '{manager_id}' not found"
                },
                timestamp=datetime.utcnow()
            )
        
    except Exception as e:
        logger.error(f"Error deleting manager {manager_id}: {e}")
        return ApiResponse(
            success=False,
            error={
                "code": "INTERNAL_ERROR",
                "message": "Failed to delete manager",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


# Publisher Management Endpoints

@router.get("/publishers")
async def list_publishers(
    admin_service: AdminService = Depends(get_admin_service_dependency),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> ApiResponse:
    """
    List all configured publishers.
    
    Returns:
        ApiResponse with list of publisher configurations
    """
    try:
        publishers = await admin_service.get_publishers()
        
        logger.info(f"Publisher list requested by {current_manager.iss}, returning {len(publishers)} publishers")
        
        return ApiResponse(
            success=True,
            data=[publisher.dict() for publisher in publishers],
            timestamp=datetime.utcnow()
        )
        
    except Exception as e:
        logger.error(f"Error listing publishers: {e}")
        return ApiResponse(
            success=False,
            error={
                "code": "INTERNAL_ERROR",
                "message": "Failed to list publishers",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


@router.post("/publishers")
async def create_publisher(
    publisher: PublisherConfig,
    admin_service: AdminService = Depends(get_admin_service_dependency),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> ApiResponse:
    """
    Create new publisher configuration.
    
    Args:
        publisher: Publisher configuration to create
        
    Returns:
        ApiResponse with created publisher configuration
    """
    try:
        created_publisher = await admin_service.create_publisher(publisher)
        
        logger.info(f"Publisher created by {current_manager.iss}: {created_publisher.id}")
        
        return ApiResponse(
            success=True,
            data=created_publisher.dict(),
            timestamp=datetime.utcnow()
        )
        
    except ValueError as e:
        if "already exists" in str(e):
            logger.warning(f"Publisher creation failed - already exists: {publisher.id}")
            return ApiResponse(
                success=False,
                error={
                    "code": AdminErrorCodes.PUBLISHER_ALREADY_EXISTS,
                    "message": f"Publisher with ID '{publisher.id}' already exists"
                },
                timestamp=datetime.utcnow()
            )
        else:
            logger.warning(f"Publisher creation validation error: {e}")
            return ApiResponse(
                success=False,
                error={
                    "code": AdminErrorCodes.VALIDATION_ERROR,
                    "message": str(e)
                },
                timestamp=datetime.utcnow()
            )
        
    except Exception as e:
        logger.error(f"Error creating publisher: {e}")
        return ApiResponse(
            success=False,
            error={
                "code": "INTERNAL_ERROR",
                "message": "Failed to create publisher",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


@router.get("/publishers/{publisher_id}")
async def get_publisher(
    publisher_id: str,
    admin_service: AdminService = Depends(get_admin_service_dependency),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> ApiResponse:
    """
    Get specific publisher configuration.
    
    Args:
        publisher_id: ID of the publisher to retrieve
        
    Returns:
        ApiResponse with publisher configuration
    """
    try:
        publisher = await admin_service.get_publisher(publisher_id)
        
        logger.info(f"Publisher {publisher_id} requested by {current_manager.iss}")
        
        return ApiResponse(
            success=True,
            data=publisher.dict(),
            timestamp=datetime.utcnow()
        )
        
    except ValueError as e:
        logger.warning(f"Publisher not found: {publisher_id}")
        return ApiResponse(
            success=False,
            error={
                "code": AdminErrorCodes.PUBLISHER_NOT_FOUND,
                "message": f"Publisher with ID '{publisher_id}' not found"
            },
            timestamp=datetime.utcnow()
        )
        
    except Exception as e:
        logger.error(f"Error getting publisher {publisher_id}: {e}")
        return ApiResponse(
            success=False,
            error={
                "code": "INTERNAL_ERROR",
                "message": "Failed to get publisher",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


@router.put("/publishers/{publisher_id}")
async def update_publisher(
    publisher_id: str,
    publisher: PublisherConfig,
    admin_service: AdminService = Depends(get_admin_service_dependency),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> ApiResponse:
    """
    Update publisher configuration.
    
    Args:
        publisher_id: ID of the publisher to update
        publisher: Updated publisher configuration
        
    Returns:
        ApiResponse with updated publisher configuration
    """
    try:
        updated_publisher = await admin_service.update_publisher(publisher_id, publisher)
        
        logger.info(f"Publisher {publisher_id} updated by {current_manager.iss}")
        
        return ApiResponse(
            success=True,
            data=updated_publisher.dict(),
            timestamp=datetime.utcnow()
        )
        
    except ValueError as e:
        logger.warning(f"Publisher update failed: {e}")
        return ApiResponse(
            success=False,
            error={
                "code": AdminErrorCodes.PUBLISHER_NOT_FOUND,
                "message": f"Publisher with ID '{publisher_id}' not found"
            },
            timestamp=datetime.utcnow()
        )
        
    except Exception as e:
        logger.error(f"Error updating publisher {publisher_id}: {e}")
        return ApiResponse(
            success=False,
            error={
                "code": "INTERNAL_ERROR",
                "message": "Failed to update publisher",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


@router.delete("/publishers/{publisher_id}")
async def delete_publisher(
    publisher_id: str,
    admin_service: AdminService = Depends(get_admin_service_dependency),
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> ApiResponse:
    """
    Delete publisher configuration.
    
    Args:
        publisher_id: ID of the publisher to delete
        
    Returns:
        ApiResponse with deletion confirmation
    """
    try:
        success = await admin_service.delete_publisher(publisher_id)
        
        if success:
            logger.info(f"Publisher {publisher_id} deleted by {current_manager.iss}")
            return ApiResponse(
                success=True,
                data={"message": f"Publisher '{publisher_id}' deleted successfully"},
                timestamp=datetime.utcnow()
            )
        else:
            logger.warning(f"Publisher deletion failed - not found: {publisher_id}")
            return ApiResponse(
                success=False,
                error={
                    "code": AdminErrorCodes.PUBLISHER_NOT_FOUND,
                    "message": f"Publisher with ID '{publisher_id}' not found"
                },
                timestamp=datetime.utcnow()
            )
        
    except Exception as e:
        logger.error(f"Error deleting publisher {publisher_id}: {e}")
        return ApiResponse(
            success=False,
            error={
                "code": "INTERNAL_ERROR",
                "message": "Failed to delete publisher",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


# Configuration Management Endpoints

@router.post("/reload-managers")
async def reload_manager_configurations(
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> ApiResponse:
    """
    Manually reload manager configurations from file.
    This clears all caches and reloads fresh configurations.
    
    Returns:
        ApiResponse with reload status and manager count
    """
    try:
        # Import here to avoid circular imports
        from app.core.dependencies import get_manager_manager
        
        manager_manager = get_manager_manager()
        if not manager_manager:
            logger.error("Manager manager not available for reload")
            return ApiResponse(
                success=False,
                error={
                    "code": "INTERNAL_ERROR",
                    "message": "Manager manager not available"
                },
                timestamp=datetime.utcnow()
            )
        
        # Reload configurations
        managers = await manager_manager.reload_manager_configurations()
        
        logger.info(f"Manager configurations manually reloaded by {current_manager.iss}: {len(managers)} managers")
        
        return ApiResponse(
            success=True,
            data={
                "message": "Manager configurations reloaded successfully",
                "managerCount": len(managers),
                "managers": [{"id": mgr.id, "name": mgr.name} for mgr in managers.values()]
            },
            timestamp=datetime.utcnow()
        )
        
    except Exception as e:
        logger.error(f"Error reloading manager configurations: {e}")
        return ApiResponse(
            success=False,
            error={
                "code": "INTERNAL_ERROR",
                "message": "Failed to reload manager configurations",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )
