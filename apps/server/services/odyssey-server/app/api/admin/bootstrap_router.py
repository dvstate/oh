"""
Bootstrap API router for initial manager registration.
"""

from fastapi import APIRouter, HTTPException, Depends, status
from datetime import datetime

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))

from shared.utils import setup_logging
from app.models.admin_models import BootstrapRequest, ApiResponse, ManagerConfig, AdminErrorCodes
from app.services.bootstrap_service import BootstrapService
from app.api.admin.dependencies import verify_bootstrap_token, get_bootstrap_service_dependency

router = APIRouter(prefix="/admin", tags=["admin-bootstrap"])
logger = setup_logging("bootstrap_router")


@router.get("/bootstrap/status")
async def get_bootstrap_status(
    bootstrap_service: BootstrapService = Depends(get_bootstrap_service_dependency)
) -> ApiResponse:
    """
    Check if bootstrap mode is active.
    
    Returns:
        ApiResponse with bootstrap status information
    """
    try:
        status_info = bootstrap_service.get_bootstrap_status()
        
        logger.info(f"Bootstrap status requested - Active: {status_info.get('isActive', False)}")
        
        return ApiResponse(
            success=True,
            data=status_info,
            timestamp=datetime.utcnow()
        )
        
    except Exception as e:
        logger.error(f"Error getting bootstrap status: {e}")
        return ApiResponse(
            success=False,
            error={
                "code": "INTERNAL_ERROR",
                "message": "Failed to get bootstrap status",
                "details": str(e)
            },
            timestamp=datetime.utcnow()
        )


@router.post("/bootstrap/register-manager")
async def register_initial_manager(
    request: BootstrapRequest,
    bootstrap_service: BootstrapService = Depends(get_bootstrap_service_dependency),
    _: bool = Depends(verify_bootstrap_token)
) -> ApiResponse:
    """
    Register initial manager using bootstrap token.
    
    Args:
        request: Bootstrap request containing manager configuration
        bootstrap_service: Bootstrap service dependency
        _: Bootstrap token verification dependency
        
    Returns:
        ApiResponse with registered manager configuration
        
    Raises:
        HTTPException: 403 if bootstrap expired, 400 for validation errors, 500 for server errors
    """
    try:
        # Check if bootstrap has expired
        if bootstrap_service.is_bootstrap_expired():
            logger.warning("Bootstrap registration attempted but bootstrap window has expired")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": AdminErrorCodes.BOOTSTRAP_EXPIRED,
                    "message": "Bootstrap window has expired"
                }
            )
        
        # Register the initial manager
        registered_manager = await bootstrap_service.register_initial_manager(request.manager)
        
        logger.info(f"Initial manager registered successfully: {registered_manager.id}")
        
        return ApiResponse(
            success=True,
            data=registered_manager.dict(),
            timestamp=datetime.utcnow()
        )
        
    except HTTPException:
        # Re-raise HTTPExceptions (like the bootstrap expired one above)
        raise
        
    except ValueError as e:
        logger.warning(f"Validation error during manager registration: {e}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": AdminErrorCodes.VALIDATION_ERROR,
                "message": str(e)
            }
        )
        
    except FileNotFoundError as e:
        logger.error(f"Config file error during manager registration: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "code": AdminErrorCodes.CONFIG_FILE_ERROR,
                "message": "Configuration file not accessible",
                "details": str(e)
            }
        )
        
    except PermissionError as e:
        logger.error(f"Permission denied during manager registration: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "code": "PERMISSION_DENIED",
                "message": "Cannot write to configuration file - check file permissions",
                "details": str(e)
            }
        )
        
    except Exception as e:
        logger.error(f"Unexpected error during manager registration: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "code": "INTERNAL_ERROR",
                "message": "Failed to register manager",
                "details": str(e)
            }
        )
