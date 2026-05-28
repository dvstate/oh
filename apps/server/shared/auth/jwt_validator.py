"""
Centralized JWT validation for the Odyssey Health system.
Handles both manager and publisher JWT authentication with unified caching logic.
"""

import hashlib
import jwt as jwt_lib
from typing import Optional, Tuple
from fastapi import HTTPException, status
from cryptography.hazmat.primitives import serialization

from ..models import ManagerJWTPayload, SensorData
from ..utils.datetime_utils import utc_now
from ..utils.logging_utils import setup_logging


class JWTValidator:
    """
    Centralized JWT validation with Redis caching.
    Handles both manager and publisher authentication.
    """
    
    def __init__(self, redis_manager, config: dict):
        self.redis_manager = redis_manager
        self.config = config
        self.logger = setup_logging("jwt-validator")
    
    def _create_token_hash(self, token: str) -> str:
        """Create a consistent hash for token caching"""
        return hashlib.sha256(token.encode()).hexdigest()[:16]
    
    async def _get_cached_result(self, token_hash: str, cache_prefix: str) -> Optional[bool]:
        """Get cached JWT verification result"""
        if not self.redis_manager.redis_client:
            return None
        
        cache_key = f"{cache_prefix}:{token_hash}"
        
        try:
            result = await self.redis_manager.redis_client.get(cache_key)
            if result == "valid":
                return True
            elif result == "invalid":
                return False
            return None
        except Exception as e:
            self.logger.error(f"Failed to get cached JWT result: {e}")
            return None
    
    async def _cache_result(self, token_hash: str, cache_prefix: str, result: bool, ttl_seconds: int = None):
        """Cache JWT verification result"""
        if not self.redis_manager.redis_client:
            return
        
        # Use JWT expiration time + buffer for cache TTL, not a fixed short TTL
        ttl = ttl_seconds or (self.config["jwt_max_age_seconds"] + 300)  # JWT max age + 5 min buffer
        cache_key = f"{cache_prefix}:{token_hash}"
        
        try:
            await self.redis_manager.redis_client.setex(
                cache_key,
                ttl,
                "valid" if result else "invalid"
            )
        except Exception as e:
            self.logger.error(f"Failed to cache JWT result: {e}")
    
    def _decode_jwt_safely(self, token: str) -> Tuple[Optional[dict], Optional[dict]]:
        """Safely decode JWT header and payload without verification"""
        try:
            header = jwt_lib.get_unverified_header(token)
        except Exception as e:
            self.logger.warning(f"Could not decode JWT header: {e}")
            header = None
        
        try:
            payload = jwt_lib.decode(
                token,
                options={"verify_signature": False, "verify_exp": False}
            )
        except Exception as e:
            self.logger.warning(f"Could not decode JWT payload: {e}")
            payload = None
        
        return header, payload
    
    async def verify_manager_jwt(self, token: str, manager_manager) -> Optional[ManagerJWTPayload]:
        """
        Verify manager JWT token with centralized caching logic.
        Returns ManagerJWTPayload if valid, None if invalid.
        """
        token_hash = self._create_token_hash(token)
        
        # Log verification attempt
        self.logger.info(f"🔐 JWT verification attempt - Token hash: {token_hash}")
        
        # Decode token for logging
        header, payload = self._decode_jwt_safely(token)
        if header:
            self.logger.info(f"🔐 JWT header: {header}")
        
        issuer = "UNKNOWN"
        if payload:
            issuer = payload.get("iss", "UNKNOWN")
            exp = payload.get("exp", "UNKNOWN")
            iat = payload.get("iat", "UNKNOWN")
            self.logger.info(f"🔐 JWT claims - Issuer: {issuer}, Issued: {iat}, Expires: {exp}")
        
        # Check cache first
        cached_result = await self._get_cached_result(token_hash, "manager_jwt_verification")
        if cached_result is not None:
            if cached_result:
                self.logger.info(f"🔐 JWT verification SUCCESS (cached) - Token hash: {token_hash}")
                # For cached valid tokens, we still need to return the payload
                # We'll need to decode it again, but this is rare compared to invalid tokens
                try:
                    # Get manager config and verify token to get payload
                    if not payload:
                        return None
                    
                    manager_id = payload.get("iss")
                    if not manager_id:
                        return None
                    
                    manager_config = await manager_manager.get_manager_config(manager_id)
                    if not manager_config:
                        return None
                    
                    # Load public key and verify
                    public_key = serialization.load_pem_public_key(
                        manager_config.publicKey.encode('utf-8')
                    )
                    
                    verified_payload = jwt_lib.decode(
                        token,
                        public_key,
                        algorithms=["RS256"],
                        options={
                            "verify_exp": True,
                            "verify_iat": True,
                            "require": ["iss", "exp", "iat"]
                        }
                    )
                    
                    return ManagerJWTPayload.model_validate(verified_payload)
                    
                except Exception as e:
                    self.logger.error(f"🔐 Cached valid token failed re-verification: {e}")
                    # Clear the bad cache entry
                    await self._cache_result(token_hash, "manager_jwt_verification", False)
                    return None
            else:
                self.logger.warning(f"🔐 JWT verification FAILED (cached) - Token hash: {token_hash}, Issuer: {issuer}")
                return None
        
        # Perform full verification
        self.logger.info(f"🔐 JWT not in cache, performing full verification - Token hash: {token_hash}")
        
        try:
            # Get issuer from payload
            if not payload:
                await self._cache_result(token_hash, "manager_jwt_verification", False)
                return None
            
            manager_id = payload.get("iss")
            if not manager_id:
                self.logger.warning("JWT token missing issuer (iss) claim")
                await self._cache_result(token_hash, "manager_jwt_verification", False)
                return None
            
            # Get manager configuration
            manager_config = await manager_manager.get_manager_config(manager_id)
            if not manager_config:
                self.logger.warning(f"Manager not found: {manager_id}")
                await self._cache_result(token_hash, "manager_jwt_verification", False)
                return None
            
            # Load public key
            try:
                public_key = serialization.load_pem_public_key(
                    manager_config.publicKey.encode('utf-8')
                )
            except Exception as e:
                self.logger.error(f"Failed to load public key for manager {manager_id}: {e}")
                await self._cache_result(token_hash, "manager_jwt_verification", False)
                return None
            
            # Verify JWT token
            try:
                verified_payload = jwt_lib.decode(
                    token,
                    public_key,
                    algorithms=["RS256"],
                    options={
                        "verify_exp": True,
                        "verify_iat": True,
                        "require": ["iss", "exp", "iat"]
                    }
                )
            except jwt_lib.ExpiredSignatureError:
                self.logger.warning(f"JWT token expired for manager {manager_id}")
                await self._cache_result(token_hash, "manager_jwt_verification", False)
                return None
            except jwt_lib.InvalidTokenError as e:
                self.logger.warning(f"Invalid JWT token for manager {manager_id}: {e}")
                await self._cache_result(token_hash, "manager_jwt_verification", False)
                return None
            
            # Validate payload structure
            try:
                jwt_payload = ManagerJWTPayload.model_validate(verified_payload)
            except Exception as e:
                self.logger.warning(f"Invalid JWT payload structure: {e}")
                await self._cache_result(token_hash, "manager_jwt_verification", False)
                return None
            
            # Validate payload contents
            if jwt_payload.iss != manager_id:
                self.logger.warning(f"JWT issuer mismatch: expected {manager_id}, got {jwt_payload.iss}")
                await self._cache_result(token_hash, "manager_jwt_verification", False)
                return None
            
            if not jwt_payload.sub:
                self.logger.warning("JWT token missing user ID (sub claim)")
                await self._cache_result(token_hash, "manager_jwt_verification", False)
                return None
            
            # Check token age
            token_age = utc_now().timestamp() - jwt_payload.iat
            max_age = self.config["jwt_max_age_seconds"]
            if token_age > max_age:
                self.logger.warning(f"JWT token too old: {token_age}s > {max_age}s")
                await self._cache_result(token_hash, "manager_jwt_verification", False)
                return None
            
            # Cache successful verification
            await self._cache_result(token_hash, "manager_jwt_verification", True)
            
            self.logger.info(f"🔐 JWT verification SUCCESS - Manager: {jwt_payload.iss}, User: {jwt_payload.sub}, Token hash: {token_hash}")
            return jwt_payload
            
        except Exception as e:
            self.logger.error(f"🔐 JWT verification EXCEPTION - Token hash: {token_hash}: {e}")
            await self._cache_result(token_hash, "manager_jwt_verification", False)
            return None
    
    async def verify_publisher_jwt(self, token: str, publisher_id: str, sensor_id: str, publisher_manager) -> bool:
        """
        Verify publisher JWT token with centralized caching logic.
        Returns True if valid, False if invalid.
        """
        token_hash = self._create_token_hash(token)
        
        # Check cache first
        cached_result = await self._get_cached_result(token_hash, "publisher_jwt_verification")
        if cached_result is not None:
            return cached_result
        
        # Perform full verification using publisher_manager
        try:
            jwt_payload = await publisher_manager.verify_jwt_token(token, publisher_id, sensor_id)
            result = jwt_payload is not None
            
            # Cache result with proper TTL
            await self._cache_result(token_hash, "publisher_jwt_verification", result)
            
            return result
            
        except Exception as e:
            self.logger.error(f"Publisher JWT verification error: {e}")
            await self._cache_result(token_hash, "publisher_jwt_verification", False)
            return False
