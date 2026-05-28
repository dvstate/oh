"""
Publisher class for publishing sensor data to Odyssey Health servers.
Provides JWT-based authentication and secure RSA key management.
Supports both HTTP POST and WebSocket connections for data publishing.
"""

import os
import time
import asyncio
import json
from datetime import datetime, timezone, timedelta
from typing import List, Tuple, Any, Optional, Dict
from pathlib import Path
from urllib.parse import urlparse

import jwt
import httpx
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

try:
    import websockets
    from websockets import State as WebSocketState
    from websockets.exceptions import ConnectionClosed, ConnectionClosedError, ConnectionClosedOK
    WEBSOCKETS_AVAILABLE = True
except ImportError:
    WEBSOCKETS_AVAILABLE = False
    WebSocketState = None

import sys
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..'))

from shared.models import SensorData
from shared.utils.datetime_utils import utc_now
from shared.utils.logging_utils import setup_logging
from .models import PublishResult
from .exceptions import (
    PublisherError,
    KeyLoadError,
    AuthenticationError,
    NetworkError,
    ServerError
)


class Publisher:
    """
    Client-side publisher for sending sensor data to Odyssey Health servers.
    
    Features:
    - RSA private key management for JWT authentication
    - Automatic JWT token generation with proper claims
    - HTTP client for sensor data publishing (fallback)
    - WebSocket client for high-throughput persistent publishing (default)
    - Public key extraction for server configuration
    - Comprehensive error handling and security validation
    """
    
    def __init__(
        self,
        server_url: str,
        publisher_id: str,
        private_key_path: Optional[str] = None,
        token_ttl_minutes: int = 5,
        timeout_seconds: int = 30,
        use_websocket: bool = True,
        websocket_reconnect_attempts: int = 3
    ):
        """
        Initialize Publisher with server URL and publisher credentials.
        
        Args:
            server_url: Odyssey Server URL (e.g., "http://localhost:8000")
            publisher_id: Publisher identifier from server config
            private_key_path: Path to RSA private key file (optional, defaults to ./keys/{publisher_id}_private.pem)
            token_ttl_minutes: JWT token time-to-live in minutes (default: 5)
            timeout_seconds: HTTP request timeout in seconds (default: 30)
            use_websocket: Use WebSocket for publishing (default: True). Falls back to HTTP if WebSocket fails.
            websocket_reconnect_attempts: Number of reconnection attempts before falling back to HTTP (default: 3)
        """
        self.server_url = server_url.rstrip('/')
        self.publisher_id = publisher_id
        self.token_ttl_minutes = token_ttl_minutes
        self.timeout_seconds = timeout_seconds
        
        # WebSocket configuration
        self._use_websocket = use_websocket and WEBSOCKETS_AVAILABLE
        self._websocket_reconnect_attempts = websocket_reconnect_attempts
        
        if use_websocket and not WEBSOCKETS_AVAILABLE:
            # Will be logged after logger is set up
            pass
        
        # Set up logging
        self.logger = setup_logging(f"publisher-{publisher_id}")
        
        # Log WebSocket availability
        if use_websocket and not WEBSOCKETS_AVAILABLE:
            self.logger.warning("WebSocket requested but 'websockets' package not installed. Falling back to HTTP.")
        
        # Determine private key path
        if private_key_path is None:
            keys_dir = Path("./keys")
            keys_dir.mkdir(exist_ok=True)
            private_key_path = keys_dir / f"{publisher_id}_private.pem"
        
        self.private_key_path = Path(private_key_path)
        
        # Load and validate private key
        self._private_key = None
        self._public_key = None
        self._load_private_key()
        
        # HTTP client configuration
        self._http_client = None
        
        # WebSocket state
        self._websocket = None
        self._websocket_authenticated = False
        self._websocket_lock = asyncio.Lock()
        
        mode = "WebSocket" if self._use_websocket else "HTTP"
        self.logger.info(f"Publisher initialized for {publisher_id} -> {server_url} (mode: {mode})")
    
    def _load_private_key(self):
        """Load and validate the RSA private key from disk."""
        try:
            if not self.private_key_path.exists():
                raise KeyLoadError(f"Private key file not found: {self.private_key_path}")
            
            # Check file permissions (should be 600 or similar)
            file_stat = self.private_key_path.stat()
            if file_stat.st_mode & 0o077:
                self.logger.warning(f"Private key file has overly permissive permissions: {oct(file_stat.st_mode)}")
            
            # Load private key
            with open(self.private_key_path, 'rb') as key_file:
                key_data = key_file.read()
            
            try:
                self._private_key = serialization.load_pem_private_key(
                    key_data,
                    password=None  # Assuming no password for simplicity
                )
            except Exception as e:
                raise KeyLoadError(f"Failed to parse private key: {e}")
            
            # Validate it's an RSA key
            if not isinstance(self._private_key, rsa.RSAPrivateKey):
                raise KeyLoadError("Private key must be an RSA key")
            
            # Extract public key
            self._public_key = self._private_key.public_key()
            
            self.logger.info("Private key loaded and validated successfully")
            
        except KeyLoadError:
            raise
        except Exception as e:
            raise KeyLoadError(f"Unexpected error loading private key: {e}")
    
    def _generate_jwt_token(self, sensor_id: str) -> str:
        """
        Generate a JWT token for the given sensor ID.
        
        Args:
            sensor_id: Sensor identifier for the data being published
            
        Returns:
            JWT token string
        """
        try:
            now = utc_now()
            exp_time = now + timedelta(minutes=self.token_ttl_minutes)
            
            payload = {
                'publisher_id': self.publisher_id,
                'sensor_id': sensor_id,
                'iat': int(now.timestamp()),
                'exp': int(exp_time.timestamp()),
                'iss': self.publisher_id
            }
            
            token = jwt.encode(
                payload,
                self._private_key,
                algorithm='RS256'
            )
            
            self.logger.debug(f"Generated JWT token for sensor {sensor_id}")
            return token
            
        except Exception as e:
            raise AuthenticationError(f"Failed to generate JWT token: {e}")
    
    def _get_websocket_url(self) -> str:
        """
        Convert HTTP server URL to WebSocket URL.
        
        Returns:
            WebSocket URL for the /sensors/ws endpoint
        """
        parsed = urlparse(self.server_url)
        
        # Convert http(s) to ws(s)
        if parsed.scheme == 'https':
            ws_scheme = 'wss'
        else:
            ws_scheme = 'ws'
        
        ws_url = f"{ws_scheme}://{parsed.netloc}/sensors/ws"
        return ws_url
    
    def is_websocket_connected(self) -> bool:
        """
        Check if WebSocket connection is currently active and authenticated.
        
        Returns:
            True if WebSocket is connected and authenticated, False otherwise
        """
        if self._websocket is None or not self._websocket_authenticated:
            return False
        try:
            # In websockets 10.0+, use .state instead of deprecated .closed attribute
            return self._websocket.state == WebSocketState.OPEN
        except Exception:
            return False
    
    async def open_websocket(self, sensor_id: str) -> bool:
        """
        Manually open and authenticate the WebSocket connection.
        
        This is optional - publish_data will automatically open the connection
        if needed. This method is provided for cases where you want to
        pre-establish the connection before publishing.
        
        Args:
            sensor_id: A sensor ID to use for initial authentication
            
        Returns:
            True if connection was established and authenticated, False otherwise
        """
        async with self._websocket_lock:
            return await self._connect_and_authenticate_websocket(sensor_id)
    
    async def close_websocket(self):
        """
        Close the WebSocket connection if open.
        
        The connection will be automatically re-established on the next
        publish_data call if use_websocket is enabled.
        """
        async with self._websocket_lock:
            if self._websocket:
                try:
                    await self._websocket.close()
                except Exception as e:
                    self.logger.debug(f"Error closing WebSocket: {e}")
                finally:
                    self._websocket = None
                    self._websocket_authenticated = False
                    self.logger.info("WebSocket connection closed")
    
    async def _connect_and_authenticate_websocket(self, sensor_id: str) -> bool:
        """
        Connect to WebSocket and authenticate with the server.
        
        Args:
            sensor_id: Sensor ID to use for initial authentication
            
        Returns:
            True if connection and authentication successful, False otherwise
        """
        if not WEBSOCKETS_AVAILABLE:
            return False
        
        # Close existing connection if any
        if self._websocket:
            try:
                await self._websocket.close()
            except Exception:
                pass
            self._websocket = None
            self._websocket_authenticated = False
        
        ws_url = self._get_websocket_url()
        self.logger.debug(f"Connecting to WebSocket: {ws_url}")
        
        try:
            # Connect to WebSocket
            self._websocket = await websockets.connect(
                ws_url,
                close_timeout=self.timeout_seconds,
                open_timeout=self.timeout_seconds
            )
            
            # Generate JWT for authentication
            jwt_token = self._generate_jwt_token(sensor_id)
            
            # Send AUTH message
            auth_message = {
                "type": "AUTH",
                "publisher_id": self.publisher_id,
                "sensor_id": sensor_id,
                "token": jwt_token
            }
            await self._websocket.send(json.dumps(auth_message))
            
            # Wait for AUTH_RESULT with timeout
            try:
                response_text = await asyncio.wait_for(
                    self._websocket.recv(),
                    timeout=self.timeout_seconds
                )
                auth_result = json.loads(response_text)
            except asyncio.TimeoutError:
                self.logger.warning("WebSocket authentication timeout")
                await self._websocket.close()
                self._websocket = None
                return False
            
            # Check authentication result
            if auth_result.get("type") == "AUTH_RESULT" and auth_result.get("success"):
                self._websocket_authenticated = True
                self.logger.info(f"WebSocket authenticated successfully: {auth_result.get('message')}")
                return True
            else:
                error_msg = auth_result.get("message", "Unknown authentication error")
                self.logger.warning(f"WebSocket authentication failed: {error_msg}")
                await self._websocket.close()
                self._websocket = None
                return False
                
        except Exception as e:
            self.logger.warning(f"WebSocket connection failed: {e}")
            if self._websocket:
                try:
                    await self._websocket.close()
                except Exception:
                    pass
            self._websocket = None
            self._websocket_authenticated = False
            return False
    
    async def _publish_via_websocket(
        self,
        sensor_data: SensorData
    ) -> PublishResult:
        """
        Publish sensor data via WebSocket connection.
        
        Args:
            sensor_data: The sensor data to publish
            
        Returns:
            PublishResult with success/failure status
        """
        try:
            # Send SENSOR_DATA message
            message = {
                "type": "SENSOR_DATA",
                "data": sensor_data.model_dump(mode='json')
            }
            await self._websocket.send(json.dumps(message))
            
            # Wait for ACK (may be disabled in fire-and-forget mode)
            try:
                response_text = await asyncio.wait_for(
                    self._websocket.recv(),
                    timeout=self.timeout_seconds
                )
                ack = json.loads(response_text)
                
                if ack.get("type") == "ACK":
                    if ack.get("status") == "accepted":
                        return PublishResult.success_result(
                            message="Data published successfully via WebSocket",
                            response_data={
                                "processing_time_ms": ack.get("processing_time_ms"),
                                "network_latency_ms": ack.get("network_latency_ms")
                            }
                        )
                    else:
                        return PublishResult.error_result(
                            message=f"Server rejected data: {ack.get('error', 'Unknown error')}",
                            error_code="SERVER_REJECTED"
                        )
                else:
                    # Unexpected message type, but data was sent
                    self.logger.warning(f"Unexpected WebSocket response type: {ack.get('type')}")
                    return PublishResult.success_result(
                        message="Data sent via WebSocket (unexpected response type)"
                    )
                    
            except asyncio.TimeoutError:
                # Timeout waiting for ACK - could be fire-and-forget mode
                self.logger.debug("No ACK received (may be fire-and-forget mode)")
                return PublishResult.success_result(
                    message="Data sent via WebSocket (no ACK - fire-and-forget mode)"
                )
                
        except (ConnectionClosed, ConnectionClosedError, ConnectionClosedOK) as e:
            # Connection was closed - clear state
            self._websocket = None
            self._websocket_authenticated = False
            raise  # Re-raise to trigger fallback
            
        except Exception as e:
            raise  # Re-raise to trigger fallback
    
    async def _publish_via_http(
        self,
        sensor_id: str,
        sensor_data: SensorData,
        jwt_token: str
    ) -> PublishResult:
        """
        Publish sensor data via HTTP POST (fallback method).
        
        Args:
            sensor_id: Sensor identifier
            sensor_data: The sensor data to publish
            jwt_token: JWT token for authentication
            
        Returns:
            PublishResult with success/failure status
        """
        client = await self._get_http_client()
        url = f"{self.server_url}/sensors"
        headers = {
            'Authorization': f'Bearer {jwt_token}'
        }
        
        self.logger.debug(f"Publishing data for sensor {sensor_id} via HTTP to {url}")
        
        try:
            response = await client.post(
                url,
                json=sensor_data.model_dump(mode='json'),
                headers=headers
            )
            
            # Handle response
            if response.status_code == 200:
                try:
                    response_data = response.json()
                except:
                    response_data = None
                
                self.logger.info(f"Successfully published data for sensor {sensor_id} via HTTP")
                return PublishResult.success_result(
                    message="Data published successfully via HTTP",
                    status_code=response.status_code,
                    response_data=response_data
                )
            
            elif response.status_code == 401:
                return PublishResult.error_result(
                    message="Authentication failed - check publisher configuration",
                    error_code="AUTHENTICATION_FAILED",
                    status_code=response.status_code
                )
            
            elif response.status_code == 403:
                return PublishResult.error_result(
                    message="Access forbidden - sensor ID may not be authorized for this publisher",
                    error_code="ACCESS_FORBIDDEN",
                    status_code=response.status_code
                )
            
            else:
                try:
                    error_detail = response.json().get('detail', 'Unknown server error')
                except:
                    error_detail = f"HTTP {response.status_code}"
                
                return PublishResult.error_result(
                    message=f"Server error: {error_detail}",
                    error_code="SERVER_ERROR",
                    status_code=response.status_code
                )
                
        except httpx.TimeoutException:
            return PublishResult.error_result(
                message=f"Request timeout after {self.timeout_seconds} seconds",
                error_code="TIMEOUT"
            )
        
        except httpx.ConnectError:
            return PublishResult.error_result(
                message=f"Failed to connect to server: {self.server_url}",
                error_code="CONNECTION_ERROR"
            )
        
        except httpx.RequestError as e:
            return PublishResult.error_result(
                message=f"Network error: {e}",
                error_code="NETWORK_ERROR"
            )
    
    async def _get_http_client(self) -> httpx.AsyncClient:
        """Get or create HTTP client with proper configuration."""
        if self._http_client is None:
            self._http_client = httpx.AsyncClient(
                timeout=httpx.Timeout(self.timeout_seconds),
                headers={
                    'Content-Type': 'application/json',
                    'User-Agent': f'OdysseyPublisher/{self.publisher_id}'
                }
            )
        return self._http_client
    
    async def publish_data(
        self,
        sensor_id: str,
        fields: List[Tuple[str, Any]],
        tags: Optional[List[Tuple[str, str]]] = None
    ) -> PublishResult:
        """
        Publish sensor data to the Odyssey Server.
        
        Uses WebSocket if enabled and available, with automatic fallback to HTTP.
        The WebSocket connection is established on first call and maintained for
        subsequent calls. If WebSocket fails, falls back to HTTP with a warning.
        
        Args:
            sensor_id: Sensor identifier
            fields: List of (field_id, value) tuples for measurements
            tags: List of (tag_id, value) tuples for metadata (optional)
            
        Returns:
            PublishResult with success/failure status and details
        """
        try:
            # Validate inputs
            if not sensor_id:
                return PublishResult.error_result("Sensor ID cannot be empty", "INVALID_SENSOR_ID")
            
            if not fields:
                return PublishResult.error_result("Fields cannot be empty", "INVALID_FIELDS")
            
            # Convert fields and tags to dictionaries
            fields_dict = dict(fields)
            tags_dict = dict(tags) if tags else {}
            
            # Create sensor data object
            sensor_data = SensorData(
                SensorId=sensor_id,
                Time=utc_now(),
                Tags=tags_dict,
                Fields=fields_dict
            )
            
            # Generate JWT token (needed for both WebSocket auth and HTTP)
            jwt_token = self._generate_jwt_token(sensor_id)
            
            # Try WebSocket if enabled
            if self._use_websocket:
                try:
                    # Ensure WebSocket is connected and authenticated
                    async with self._websocket_lock:
                        if not self.is_websocket_connected():
                            # Try to connect with retry attempts
                            connected = False
                            for attempt in range(self._websocket_reconnect_attempts):
                                self.logger.debug(f"WebSocket connection attempt {attempt + 1}/{self._websocket_reconnect_attempts}")
                                if await self._connect_and_authenticate_websocket(sensor_id):
                                    connected = True
                                    break
                                await asyncio.sleep(0.5 * (attempt + 1))  # Exponential backoff
                            
                            if not connected:
                                # Fall back to HTTP
                                self.logger.warning("WebSocket connection failed after retries, falling back to HTTP")
                                return await self._publish_via_http(sensor_id, sensor_data, jwt_token)
                    
                    # Publish via WebSocket
                    return await self._publish_via_websocket(sensor_data)
                    
                except (ConnectionClosed, ConnectionClosedError, ConnectionClosedOK) as e:
                    # Connection lost during publish - clear state and fall back to HTTP
                    self._websocket = None
                    self._websocket_authenticated = False
                    self.logger.warning(f"WebSocket connection lost: {e}, falling back to HTTP")
                    return await self._publish_via_http(sensor_id, sensor_data, jwt_token)
                    
                except Exception as e:
                    # Other WebSocket error - fall back to HTTP
                    self.logger.warning(f"WebSocket error: {e}, falling back to HTTP")
                    return await self._publish_via_http(sensor_id, sensor_data, jwt_token)
            
            else:
                # WebSocket disabled - use HTTP directly
                return await self._publish_via_http(sensor_id, sensor_data, jwt_token)
                
        except AuthenticationError as e:
            return PublishResult.error_result(
                message=str(e),
                error_code="AUTHENTICATION_ERROR"
            )
        
        except Exception as e:
            self.logger.error(f"Unexpected error publishing data: {e}")
            return PublishResult.error_result(
                message=f"Unexpected error: {e}",
                error_code="UNEXPECTED_ERROR"
            )
    
    def get_public_key(self) -> str:
        """
        Get the RSA public key corresponding to the private key.
        
        Returns:
            Public key in PEM format
        """
        if self._public_key is None:
            raise KeyLoadError("Private key not loaded")
        
        try:
            public_key_pem = self._public_key.public_bytes(
                encoding=serialization.Encoding.PEM,
                format=serialization.PublicFormat.SubjectPublicKeyInfo
            )
            return public_key_pem.decode('utf-8')
        
        except Exception as e:
            raise KeyLoadError(f"Failed to extract public key: {e}")
    
    def print_setup_info(self):
        """Print publisher_id and public key for server configuration."""
        print(f"\n=== Publisher Setup Information ===")
        print(f"Publisher ID: {self.publisher_id}")
        print(f"Server URL: {self.server_url}")
        print(f"Private Key Path: {self.private_key_path}")
        print(f"\nPublic Key for Server Configuration:")
        print(self.get_public_key())
        print(f"\n=== Copy the above public key to your Odyssey Server publisher configuration ===\n")
    
    async def close(self):
        """Close HTTP client, WebSocket, and clean up all resources."""
        # Close WebSocket connection
        if self._websocket:
            try:
                await self._websocket.close()
            except Exception as e:
                self.logger.debug(f"Error closing WebSocket: {e}")
            finally:
                self._websocket = None
                self._websocket_authenticated = False
        
        # Close HTTP client
        if self._http_client:
            await self._http_client.aclose()
            self._http_client = None
        
        self.logger.info("Publisher closed")
    
    async def __aenter__(self):
        """Async context manager entry."""
        return self
    
    async def __aexit__(self, exc_type, exc_val, exc_tb):
        """Async context manager exit."""
        await self.close()


# Convenience function for generating RSA key pairs
def generate_key_pair(publisher_id: str, keys_dir: str = "./keys", key_size: int = 2048) -> Tuple[str, str]:
    """
    Generate a new RSA key pair for a publisher.
    
    Args:
        publisher_id: Publisher identifier
        keys_dir: Directory to store keys (default: ./keys)
        key_size: RSA key size in bits (default: 2048)
        
    Returns:
        Tuple of (private_key_path, public_key_path)
    """
    keys_path = Path(keys_dir)
    keys_path.mkdir(exist_ok=True)
    
    # Generate private key
    private_key = rsa.generate_private_key(
        public_exponent=65537,
        key_size=key_size
    )
    
    # Get public key
    public_key = private_key.public_key()
    
    # Save private key
    private_key_path = keys_path / f"{publisher_id}_private.pem"
    with open(private_key_path, 'wb') as f:
        f.write(private_key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.PKCS8,
            encryption_algorithm=serialization.NoEncryption()
        ))
    
    # Set secure permissions on private key
    os.chmod(private_key_path, 0o600)
    
    # Save public key
    public_key_path = keys_path / f"{publisher_id}_public.pem"
    with open(public_key_path, 'wb') as f:
        f.write(public_key.public_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PublicFormat.SubjectPublicKeyInfo
        ))
    
    print(f"Generated RSA key pair for publisher '{publisher_id}':")
    print(f"  Private key: {private_key_path}")
    print(f"  Public key: {public_key_path}")
    
    return str(private_key_path), str(public_key_path)
