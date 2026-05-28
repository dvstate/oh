"""
Dependency injection functions for Odyssey Server.
Provides reusable dependencies for publisher JWT authentication and singleton management.
"""
from typing import Optional, Tuple
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
from shared.models import SensorData, ManagerJWTPayload
from shared.utils import setup_logging
from shared.core.redis_manager import RedisManager
from shared.auth.publisher_manager import PublisherManager
from shared.auth.manager_manager import ManagerManager
from shared.auth.jwt_validator import JWTValidator
from app.services.bootstrap_service import BootstrapService
from app.services.admin_service import AdminService
from app.core.config import settings

# Security scheme
security = HTTPBearer()
logger = setup_logging("dependencies")

# ============================================================================
# SINGLETON INSTANCE MANAGEMENT
# These are initialized by lifespan.py during startup
# ============================================================================

_redis_manager: RedisManager | None = None
_publisher_manager: PublisherManager | None = None
_manager_manager: ManagerManager | None = None
_jwt_validator: JWTValidator | None = None
_bootstrap_service: BootstrapService | None = None
_admin_service: AdminService | None = None
_server_version: str | None = None


# Setter functions (called by lifespan during startup)
def set_redis_manager(manager: RedisManager):
    global _redis_manager
    _redis_manager = manager


def set_publisher_manager(manager: PublisherManager):
    global _publisher_manager
    _publisher_manager = manager


def set_manager_manager(manager: ManagerManager):
    global _manager_manager
    _manager_manager = manager


def set_jwt_validator(validator: JWTValidator):
    global _jwt_validator
    _jwt_validator = validator


def set_bootstrap_service(service: BootstrapService):
    global _bootstrap_service
    _bootstrap_service = service


def set_admin_service(service: AdminService):
    global _admin_service
    _admin_service = service


def set_server_version(version: str):
    global _server_version
    _server_version = version


# Getter functions (used as FastAPI dependencies)
def get_redis_manager() -> RedisManager:
    """Dependency to get Redis manager instance."""
    if not _redis_manager:
        raise RuntimeError("Redis manager not initialized")
    return _redis_manager


def get_publisher_manager() -> PublisherManager:
    """Dependency to get publisher manager instance."""
    if not _publisher_manager:
        raise RuntimeError("Publisher manager not initialized")
    return _publisher_manager


def get_manager_manager() -> ManagerManager:
    """Dependency to get manager manager instance."""
    if not _manager_manager:
        raise RuntimeError("Manager manager not initialized")
    return _manager_manager


def get_bootstrap_service() -> BootstrapService:
    """Dependency to get bootstrap service instance."""
    if not _bootstrap_service:
        raise RuntimeError("Bootstrap service not initialized")
    return _bootstrap_service


def get_admin_service() -> AdminService:
    """Dependency to get admin service instance."""
    if not _admin_service:
        raise RuntimeError("Admin service not initialized")
    return _admin_service


def get_jwt_validator() -> JWTValidator:
    """Dependency to get JWT validator instance."""
    if not _jwt_validator:
        raise RuntimeError("JWT validator not initialized")
    return _jwt_validator


def get_server_version() -> str:
    """Get the server version string."""
    return _server_version or "unknown"


# ============================================================================
# AUTHENTICATION DEPENDENCIES
# ============================================================================

async def verify_publisher_jwt(
    sensor_data: SensorData,
    credentials: HTTPAuthorizationCredentials = Depends(security)
) -> Tuple[Optional[str], bool]:
    """
    JWT authentication dependency for publisher sensor data.
    Returns (publisher_id, is_authenticated) tuple.
    
    When publisher security is disabled, returns (None, True).
    When publisher security is enabled:
    - If JWT is valid, returns (publisher_id, True)
    - If JWT is invalid or missing, returns (None, False)
    """
    # If publisher security is disabled, allow all requests
    if not settings.publisher_security_enabled:
        return None, True
    
    publisher_manager = get_publisher_manager()
    
    if not credentials:
        logger.warning("Publisher security enabled but no JWT token provided")
        return None, False
    
    try:
        import hashlib
        import jwt
        
        # Create token hash for caching
        token_hash = hashlib.sha256(credentials.credentials.encode()).hexdigest()[:16]
        
        # Check cache first for performance
        cached_result = await publisher_manager.get_cached_jwt_verification_result(token_hash)
        if cached_result is not None and not cached_result:
            logger.warning("JWT token failed verification (cached)")
            return None, False
        
        # Extract publisher_id and sensor_id from JWT payload (without verification)
        try:
            unverified_payload = jwt.decode(
                credentials.credentials,
                options={"verify_signature": False, "verify_exp": False}
            )
            publisher_id = unverified_payload.get("publisher_id")
            jwt_sensor_id = unverified_payload.get("sensor_id")
        except Exception as e:
            logger.warning(f"Failed to decode JWT payload: {e}")
            await publisher_manager.cache_jwt_verification_result(token_hash, False)
            return None, False
        
        if not publisher_id or not jwt_sensor_id:
            logger.warning("JWT payload missing required fields")
            await publisher_manager.cache_jwt_verification_result(token_hash, False)
            return None, False
        
        # Verify that JWT sensor_id matches the actual sensor data
        if jwt_sensor_id != sensor_data.SensorId:
            logger.warning(f"JWT sensor_id mismatch: {jwt_sensor_id} != {sensor_data.SensorId}")
            await publisher_manager.cache_jwt_verification_result(token_hash, False)
            return None, False
        
        # Verify JWT token with publisher's public key
        jwt_payload = await publisher_manager.verify_jwt_token(
            credentials.credentials,
            publisher_id,
            sensor_data.SensorId
        )
        
        if jwt_payload:
            # Cache successful verification
            await publisher_manager.cache_jwt_verification_result(token_hash, True)
            logger.debug(f"Publisher JWT verified: {publisher_id} for sensor {sensor_data.SensorId}")
            return publisher_id, True
        else:
            # Cache failed verification
            await publisher_manager.cache_jwt_verification_result(token_hash, False)
            logger.warning(f"JWT verification failed for publisher {publisher_id}")
            return None, False
            
    except Exception as e:
        logger.error(f"Publisher JWT verification error: {e}")
        return None, False


async def require_publisher_auth(
    sensor_data: SensorData,
    publisher_auth: Tuple[Optional[str], bool] = Depends(verify_publisher_jwt)
) -> str:
    """
    Dependency that requires publisher authentication.
    Returns publisher_id if authenticated, raises HTTPException if not.
    """
    publisher_id, publisher_authenticated = publisher_auth
    
    if settings.publisher_security_enabled and not publisher_authenticated:
        logger.warning(f"Publisher authentication failed for sensor {sensor_data.SensorId}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Publisher JWT authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    return publisher_id


async def authenticate_manager(
    credentials: HTTPAuthorizationCredentials = Depends(security)
) -> ManagerJWTPayload:
    """
    Manager JWT authentication dependency using centralized JWT validator.
    Returns ManagerJWTPayload if authenticated, raises HTTPException if not.
    Manager authentication is always required (no disable option).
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
            logger.debug(f"Manager JWT verified: {jwt_payload.iss} for user {jwt_payload.sub}")
            return jwt_payload
        else:
            logger.warning("Manager JWT verification failed")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Unauthorized",
                headers={"WWW-Authenticate": "Bearer"},
            )
            
    except HTTPException:
        # Re-raise HTTP exceptions
        raise
    except Exception as e:
        logger.error(f"Manager JWT verification error: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized",
            headers={"WWW-Authenticate": "Bearer"},
        )


def extract_manager_user_ids(
    jwt_payload: ManagerJWTPayload = Depends(authenticate_manager)
) -> Tuple[str, str]:
    """
    Extract manager ID and user ID from authenticated JWT payload.
    Returns (manager_id, user_id) tuple.
    """
    try:
        manager_manager = get_manager_manager()
        manager_id, user_id = manager_manager.extract_manager_and_user_ids(jwt_payload)
        return manager_id, user_id
    except Exception as e:
        logger.error(f"Failed to extract manager and user IDs: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid JWT token claims",
            headers={"WWW-Authenticate": "Bearer"},
        )