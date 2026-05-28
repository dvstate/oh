"""
Bootstrap service for Odyssey Server admin API.
Handles secure bootstrap process for initial manager registration.
"""

import json
import logging
import os
from datetime import datetime, timedelta
from typing import Optional, Dict, Any

from app.core.config import settings
from app.models.admin_models import ManagerConfig, AdminErrorCodes

logger = logging.getLogger(__name__)

class BootstrapService:
    """Service for handling bootstrap operations."""
    
    def __init__(self, manager_manager=None):
        self.startup_time = datetime.utcnow()
        self.bootstrap_completed = False
        self.manager_manager = manager_manager
    
    def is_bootstrap_active(self) -> bool:
        """Check if bootstrap mode is currently active."""
        if not settings.bootstrap_enabled:
            return False
        
        if self.is_bootstrap_expired():
            return False
        
        return True
    
    def validate_bootstrap_token(self, token: str) -> bool:
        """Validate the provided bootstrap token."""
        if not token:
            return False
        
        # Remove 'Bootstrap ' prefix if present (primary format)
        if token.startswith('Bootstrap '):
            token = token[10:]
        # Remove 'Bearer ' prefix if present (backward compatibility)
        elif token.startswith('Bearer '):
            token = token[7:]
        
        return token == settings.admin_bootstrap_token
    
    def is_bootstrap_expired(self) -> bool:
        """Check if bootstrap window has expired."""
        if not settings.bootstrap_enabled:
            return True
        
        expiry_time = self.startup_time + timedelta(hours=settings.bootstrap_timeout_hours)
        return datetime.utcnow() > expiry_time
    
    def has_managers_configured(self) -> bool:
        """Check if any managers are already configured."""
        try:
            if not os.path.exists(settings.managers_config_file):
                return False
            
            with open(settings.managers_config_file, 'r') as f:
                managers = json.load(f)
                return len(managers) > 0
        except Exception as e:
            logger.error(f"Error checking managers configuration: {e}")
            return False
    
    def get_bootstrap_status(self) -> Dict[str, Any]:
        """Get current bootstrap status information."""
        if not settings.bootstrap_enabled:
            return {
                "isActive": False,
                "reason": "Bootstrap token not configured"
            }
        
        if self.is_bootstrap_expired():
            return {
                "isActive": False,
                "reason": "Bootstrap window expired"
            }
        
        # Calculate time remaining
        expiry_time = self.startup_time + timedelta(hours=settings.bootstrap_timeout_hours)
        time_remaining = expiry_time - datetime.utcnow()
        
        return {
            "isActive": True,
            "timeRemaining": int(time_remaining.total_seconds()),
            "expiresAt": expiry_time.isoformat()
        }
    
    async def register_initial_manager(self, manager: ManagerConfig) -> ManagerConfig:
        """
        Register initial manager using bootstrap token (Replace Mode).
        Replaces all existing managers with the new manager configuration.
        """
        try:
            # Ensure managers config directory exists
            os.makedirs(os.path.dirname(settings.managers_config_file), exist_ok=True)
            
            # Add timestamps
            now = datetime.utcnow()
            manager.createdAt = now
            manager.updatedAt = now
            
            # Replace Mode: Create fresh manager list with only the new manager
            manager_dict = manager.dict(by_alias=True)
            managers = [manager_dict]
            
            # Write to file atomically
            temp_file = settings.managers_config_file + '.tmp'
            with open(temp_file, 'w') as f:
                json.dump(managers, f, indent=2, default=str)
            
            # Atomic move
            os.rename(temp_file, settings.managers_config_file)
            
            logger.info(f"Bootstrap completed: registered manager '{manager.id}' (Replace Mode)")
            
            # Trigger manager configuration reload so the new manager is immediately available
            await self._reload_manager_configurations()
            
            return manager
            
        except Exception as e:
            logger.error(f"Error registering initial manager: {e}")
            # Clean up temp file if it exists
            temp_file = settings.managers_config_file + '.tmp'
            if os.path.exists(temp_file):
                os.remove(temp_file)
            raise
    
    async def _reload_manager_configurations(self):
        """Trigger manager configuration reload after bootstrap."""
        try:
            if self.manager_manager:
                # First, explicitly clear JWT verification cache to ensure fresh authentication
                logger.info("Clearing JWT verification cache before manager reload...")
                await self._clear_jwt_verification_cache()
                
                # Then reload manager configurations
                await self.manager_manager.reload_manager_configurations()
                logger.info("Manager configurations reloaded after bootstrap")
                
                # Verify the reload was successful
                await self._verify_manager_reload()
            else:
                logger.warning("Manager manager not available for reload")
                
        except Exception as e:
            logger.error(f"Failed to reload manager configurations after bootstrap: {e}")
            # Don't raise - bootstrap should still succeed even if reload fails
    
    async def _clear_jwt_verification_cache(self):
        """Explicitly clear JWT verification cache to ensure fresh authentication."""
        try:
            if self.manager_manager and self.manager_manager.redis_manager.redis_client:
                redis_client = self.manager_manager.redis_manager.redis_client
                
                # Get all JWT verification cache keys
                jwt_keys = await redis_client.keys("manager_jwt_verification:*")
                if jwt_keys:
                    deleted_count = await redis_client.delete(*jwt_keys)
                    logger.info(f"Cleared {deleted_count} JWT verification cache entries")
                else:
                    logger.info("No JWT verification cache entries to clear")
                    
                # Also clear any manager config cache to force fresh reload
                manager_keys = await redis_client.keys("manager_config:*")
                if manager_keys:
                    deleted_count = await redis_client.delete(*manager_keys)
                    logger.info(f"Cleared {deleted_count} manager config cache entries")
                
                # Clear manager index
                await redis_client.delete("manager_index")
                logger.info("Cleared manager index cache")
                
            else:
                logger.warning("Redis client not available for cache clearing")
                
        except Exception as e:
            logger.error(f"Failed to clear JWT verification cache: {e}")
            # Don't raise - continue with bootstrap process
    
    async def _verify_manager_reload(self):
        """Verify that manager configurations were reloaded successfully."""
        try:
            if self.manager_manager:
                # Try to get the manager config to verify it's loaded
                managers = await self.manager_manager.load_manager_configurations()
                if managers:
                    logger.info(f"Verified manager reload: {len(managers)} managers loaded")
                    for manager_id in managers.keys():
                        logger.info(f"  - Manager available: {manager_id}")
                else:
                    logger.warning("Manager reload verification failed: no managers loaded")
            
        except Exception as e:
            logger.error(f"Failed to verify manager reload: {e}")
    
    def get_time_remaining(self) -> Optional[int]:
        """Get remaining time in bootstrap window (seconds)."""
        if not self.is_bootstrap_active():
            return None
        
        expiry_time = self.startup_time + timedelta(hours=settings.bootstrap_timeout_hours)
        time_remaining = expiry_time - datetime.utcnow()
        return max(0, int(time_remaining.total_seconds()))
