"""
Admin API dependencies for bootstrap and authentication.
"""

from typing import Optional
from fastapi import Header, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))

from shared.models import ManagerJWTPayload
from shared.utils import setup_logging
from app.core.dependencies import get_bootstrap_service, get_admin_service, get_manager_manager, get_jwt_validator
from app.services.bootstrap_service import BootstrapService
from app.services.admin_service import AdminService

# Security scheme
security = HTTPBearer()
logger = setup_logging("admin_dependencies")


async def verify_bootstrap_token(
    authorization: str = Header()
) -> bool:
    """
    Verify bootstrap token for initial setup.
    Returns True if token is valid, raises HTTPException if not.
    """
    bootstrap_service = get_bootstrap_service()
    
    # Check if bootstrap mode is active
    if not bootstrap_service.is_bootstrap_active():
        logger.warning("Bootstrap endpoint accessed but bootstrap mode is not active")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bootstrap mode is not active"
        )
    
    # Extract token from Authorization header
    token = authorization
    if token.startswith("Bootstrap "):
        token = token[10:]  # Remove "Bootstrap " prefix
    elif token.startswith("Bearer "):
        token = token[7:]  # Remove "Bearer " prefix (for backward compatibility)
    
    # Validate bootstrap token
    if not bootstrap_service.validate_bootstrap_token(token):
        logger.warning(f"Invalid bootstrap token provided. Expected format: 'Bootstrap <token>' or 'Bearer <token>'")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid bootstrap token",
            headers={"WWW-Authenticate": "Bootstrap"},
        )
    
    logger.info("Bootstrap token verified successfully")
    return True


async def verify_manager_jwt(
    credentials: HTTPAuthorizationCredentials = Depends(security)
) -> ManagerJWTPayload:
    """
    Verify JWT token from authenticated manager using centralized JWT validator.
    Returns ManagerJWTPayload if authenticated, raises HTTPException if not.
    """
    jwt_validator = get_jwt_validator()
    manager_manager = get_manager_manager()
    
    if not credentials:
        logger.warning("Manager authentication required but no JWT token provided")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    try:
        # Use centralized JWT validator
        jwt_payload = await jwt_validator.verify_manager_jwt(credentials.credentials, manager_manager)
        
        if jwt_payload:
            return jwt_payload
        else:
            logger.error("🔐 JWT verification FAILED - centralized validator returned None")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Unauthorized",
                headers={"WWW-Authenticate": "Bearer"},
            )
            
    except HTTPException:
        # Re-raise HTTP exceptions
        raise
    except Exception as e:
        logger.error(f"🔐 JWT verification EXCEPTION: {e}")
        logger.error(f"🔐 Exception type: {type(e).__name__}")
        import traceback
        logger.error(f"🔐 Exception traceback: {traceback.format_exc()}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized",
            headers={"WWW-Authenticate": "Bearer"},
        )


def get_bootstrap_service_dependency() -> BootstrapService:
    """
    Dependency to get bootstrap service instance.
    """
    return get_bootstrap_service()


def get_admin_service_dependency() -> AdminService:
    """
    Dependency to get admin service instance.
    """
    return get_admin_service()
