# Odyssey Health Publisher

A client-side publisher for sending sensor data to Odyssey Health servers with JWT-based authentication and secure RSA key management.

## Features

- **WebSocket Publishing (Default)**: High-throughput persistent WebSocket connections for efficient data publishing
- **HTTP Fallback**: Automatic fallback to HTTP POST if WebSocket fails
- **RSA Private Key Management**: Secure loading and validation of RSA private keys
- **JWT Authentication**: Automatic JWT token generation with proper claims
- **Public Key Extraction**: Easy extraction of public keys for server configuration
- **Comprehensive Error Handling**: Detailed error reporting and recovery
- **Security Best Practices**: File permission checks and secure key handling

## Quick Start

### 1. Generate RSA Key Pair

```python
from shared.publishers import generate_key_pair

# Generate a new RSA key pair for your publisher
private_key_path, public_key_path = generate_key_pair("my_sensor_station")
```

This creates:

- `./keys/my_sensor_station_private.pem` (private key, 600 permissions)
- `./keys/my_sensor_station_public.pem` (public key for reference)

### 2. Configure Odyssey Server

Add your publisher to the server's publisher configuration file (`config/publishers.json`):

```json
[
  {
    "id": "my_sensor_station",
    "name": "My Sensor Station",
    "description": "Temperature and humidity sensors",
    "sensorIds": ["temperature_sensor", "humidity_sensor"],
    "publicKey": "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA...\n-----END PUBLIC KEY-----"
  }
]
```

### 3. Publish Sensor Data

```python
import asyncio
from shared.publishers import Publisher

async def main():
    # Initialize publisher
    publisher = Publisher(
        server_url="http://localhost:8000",
        publisher_id="my_sensor_station"
    )

    # Print setup information (run once to get public key)
    publisher.print_setup_info()

    # Publish sensor data
    result = await publisher.publish_data(
        sensor_id="temperature_sensor",
        fields=[("temperature", 23.5), ("unit", "celsius")],
        tags=[("location", "room_1"), ("floor", "2")]
    )

    if result.success:
        print(f"✅ {result.message}")
    else:
        print(f"❌ {result.message} (Code: {result.error_code})")

    # Clean up
    await publisher.close()

# Run the example
asyncio.run(main())
```

## API Reference

### Publisher Class

#### Constructor

```python
Publisher(
    server_url: str,
    publisher_id: str,
    private_key_path: Optional[str] = None,
    token_ttl_minutes: int = 5,
    timeout_seconds: int = 30,
    use_websocket: bool = True,
    websocket_reconnect_attempts: int = 3
)
```

**Parameters:**

- `server_url`: Odyssey Server URL (e.g., "http://localhost:8000")
- `publisher_id`: Publisher identifier from server config
- `private_key_path`: Path to RSA private key file (defaults to `./keys/{publisher_id}_private.pem`)
- `token_ttl_minutes`: JWT token time-to-live in minutes (default: 5)
- `timeout_seconds`: HTTP request timeout in seconds (default: 30)
- `use_websocket`: Use WebSocket for publishing (default: True). Falls back to HTTP if WebSocket fails.
- `websocket_reconnect_attempts`: Number of reconnection attempts before falling back to HTTP (default: 3)

#### Methods

##### `publish_data(sensor_id, fields, tags=None)`

Publish sensor data to the Odyssey Server.

**Parameters:**

- `sensor_id` (str): Sensor identifier
- `fields` (List[Tuple[str, Any]]): List of (field_id, value) tuples for measurements
- `tags` (List[Tuple[str, str]], optional): List of (tag_id, value) tuples for metadata

**Returns:**

- `PublishResult`: Result object with success status and details

**Example:**

```python
result = await publisher.publish_data(
    sensor_id="engine_rpm",
    fields=[("rpm", 2500), ("temperature", 85.5)],
    tags=[("engine_id", "port"), ("location", "deck")]
)
```

##### `get_public_key()`

Get the RSA public key corresponding to the private key.

**Returns:**

- `str`: Public key in PEM format

##### `print_setup_info()`

Print publisher_id and public key for server configuration.

##### `close()`

Close HTTP client, WebSocket, and clean up all resources.

##### `open_websocket(sensor_id)` (Optional)

Manually open and authenticate the WebSocket connection. This is optional since `publish_data` will automatically open the connection if needed.

**Parameters:**

- `sensor_id` (str): A sensor ID to use for initial authentication

**Returns:**

- `bool`: True if connection was established and authenticated, False otherwise

##### `close_websocket()` (Optional)

Close the WebSocket connection if open. The connection will be automatically re-established on the next `publish_data` call.

##### `is_websocket_connected()`

Check if WebSocket connection is currently active and authenticated.

**Returns:**

- `bool`: True if WebSocket is connected and authenticated, False otherwise

### PublishResult Class

Result object returned by `publish_data()`.

**Attributes:**

- `success` (bool): Whether the operation succeeded
- `status_code` (Optional[int]): HTTP status code from server
- `message` (str): Success message or error description
- `error_code` (Optional[str]): Error code for failed operations
- `response_data` (Optional[Dict]): Additional response data from server

### Utility Functions

#### `generate_key_pair(publisher_id, keys_dir="./keys", key_size=2048)`

Generate a new RSA key pair for a publisher.

**Parameters:**

- `publisher_id` (str): Publisher identifier
- `keys_dir` (str): Directory to store keys (default: "./keys")
- `key_size` (int): RSA key size in bits (default: 2048)

**Returns:**

- `Tuple[str, str]`: (private_key_path, public_key_path)

## Advanced Usage

### Using Context Manager

```python
async def publish_with_context_manager():
    async with Publisher("http://localhost:8000", "my_station") as publisher:
        result = await publisher.publish_data(
            sensor_id="temperature",
            fields=[("value", 22.1)]
        )
        return result
```

### WebSocket Mode (Default)

WebSocket mode provides higher throughput by maintaining a persistent connection:

```python
async def websocket_publishing():
    # WebSocket mode is enabled by default
    publisher = Publisher("http://localhost:8000", "my_station")

    # First call establishes WebSocket connection
    result = await publisher.publish_data(
        sensor_id="temperature",
        fields=[("value", 22.1)]
    )
    print(f"First publish: {result.message}")

    # Subsequent calls reuse the same connection (fast!)
    for i in range(100):
        result = await publisher.publish_data(
            sensor_id="temperature",
            fields=[("value", 22.1 + i * 0.1)]
        )

    # Check connection status
    print(f"WebSocket connected: {publisher.is_websocket_connected()}")

    await publisher.close()
```

### HTTP-Only Mode

Disable WebSocket to use only HTTP POST:

```python
async def http_only_publishing():
    publisher = Publisher(
        server_url="http://localhost:8000",
        publisher_id="my_station",
        use_websocket=False  # Disable WebSocket, use HTTP only
    )

    result = await publisher.publish_data(
        sensor_id="temperature",
        fields=[("value", 22.1)]
    )

    await publisher.close()
```

### Manual WebSocket Control

For advanced control over the WebSocket lifecycle:

```python
async def manual_websocket_control():
    publisher = Publisher("http://localhost:8000", "my_station")

    # Pre-establish connection before publishing
    connected = await publisher.open_websocket("temperature")
    if connected:
        print("WebSocket connected and authenticated")

    # Publish data over established connection
    result = await publisher.publish_data(
        sensor_id="temperature",
        fields=[("value", 22.1)]
    )

    # Manually close WebSocket (optional)
    await publisher.close_websocket()

    # Next publish will auto-reconnect
    result = await publisher.publish_data(
        sensor_id="temperature",
        fields=[("value", 23.0)]
    )

    await publisher.close()
```

### Custom Key Path

```python
publisher = Publisher(
    server_url="http://localhost:8000",
    publisher_id="my_station",
    private_key_path="/secure/keys/my_station.pem"
)
```

### Batch Publishing

```python
async def publish_multiple_sensors():
    publisher = Publisher("http://localhost:8000", "weather_station")

    sensors = [
        ("temperature", [("value", 23.5), ("unit", "celsius")]),
        ("humidity", [("value", 65.2), ("unit", "percent")]),
        ("pressure", [("value", 1013.25), ("unit", "hPa")])
    ]

    results = []
    for sensor_id, fields in sensors:
        result = await publisher.publish_data(sensor_id, fields)
        results.append(result)

    await publisher.close()
    return results
```

### Publishing Array Fields

Sensor data fields can contain arrays of scalar values (int, float, str, bool). This is useful for logging time-series samples, waveform data, or any multi-value measurements.

**Important:** Array fields are for **logging and post-analysis only**. They are **NOT compatible** with health checks or alert rules.

```python
async def publish_with_array_fields():
    publisher = Publisher("http://localhost:8000", "vibration_monitor")

    # Array field example - vibration samples over time
    result = await publisher.publish_data(
        sensor_id="vibration_sensor",
        fields=[
            ("peak_amplitude", 0.45),                           # Scalar field - can be used in health checks
            ("samples", [0.12, 0.34, 0.45, 0.23, 0.18, 0.31]),  # Array field - stored for analysis only
            ("frequencies", [120, 240, 360, 480]),              # Another array field
            ("status", "normal")                                 # Scalar field
        ],
        tags=[("machine_id", "pump_1")]
    )

    await publisher.close()
    return result
```

#### How Array Fields are Stored

When array fields are stored in InfluxDB, they are:

1. **JSON-serialized**: The array is converted to a JSON string
2. **Field name suffixed**: `_json` is appended to the field name

For example:
| Published Field Name | InfluxDB Field Name | Stored Value |
|---------------------|---------------------|--------------|
| `samples` | `samples_json` | `"[0.12, 0.34, 0.45, 0.23]"` |
| `frequencies` | `frequencies_json` | `"[120, 240, 360, 480]"` |

**Warning**: If you configure a health check or alert rule that targets an array field, it will be skipped with a warning log message. The rule will not cause errors, but it will never match array fields.

### Error Handling

```python
async def robust_publishing():
    publisher = Publisher("http://localhost:8000", "my_station")

    try:
        result = await publisher.publish_data(
            sensor_id="temperature",
            fields=[("value", 23.5)]
        )

        if not result.success:
            if result.error_code == "AUTHENTICATION_FAILED":
                print("Check publisher configuration on server")
            elif result.error_code == "CONNECTION_ERROR":
                print("Server is not reachable")
            elif result.error_code == "TIMEOUT":
                print("Request timed out - server may be overloaded")
            else:
                print(f"Unknown error: {result.message}")

    except Exception as e:
        print(f"Unexpected error: {e}")

    finally:
        await publisher.close()
```

## Error Codes

| Error Code              | Description                 | Action                            |
| ----------------------- | --------------------------- | --------------------------------- |
| `INVALID_SENSOR_ID`     | Sensor ID is empty          | Provide valid sensor ID           |
| `INVALID_FIELDS`        | Fields list is empty        | Provide measurement fields        |
| `AUTHENTICATION_FAILED` | JWT authentication failed   | Check publisher config on server  |
| `ACCESS_FORBIDDEN`      | Sensor ID not authorized    | Add sensor ID to publisher config |
| `CONNECTION_ERROR`      | Cannot connect to server    | Check server URL and network      |
| `TIMEOUT`               | Request timed out           | Check server performance          |
| `NETWORK_ERROR`         | Network communication error | Check network connectivity        |
| `SERVER_ERROR`          | Server returned error       | Check server logs                 |
| `AUTHENTICATION_ERROR`  | JWT generation failed       | Check private key                 |
| `UNEXPECTED_ERROR`      | Unexpected error occurred   | Check logs for details            |

## Security Considerations

### Private Key Security

1. **File Permissions**: Private key files should have 600 permissions (owner read/write only)
2. **Storage Location**: Store private keys in a secure directory with restricted access
3. **Key Rotation**: Regularly rotate RSA key pairs for enhanced security
4. **No Passwords**: Current implementation assumes no password on private keys for simplicity

### JWT Token Security

1. **Short Expiration**: Default 5-minute token lifetime prevents long-term token abuse
2. **Per-Request Tokens**: New token generated for each request prevents replay attacks
3. **Proper Claims**: All required claims (publisher_id, sensor_id, iat, exp) included
4. **RS256 Algorithm**: Industry-standard RSA signature algorithm

### Network Security

1. **HTTPS Support**: Use HTTPS URLs for production deployments
2. **Certificate Validation**: SSL certificates are properly validated
3. **Timeout Handling**: Prevents hanging connections
4. **Error Handling**: Sensitive information not exposed in error messages

## Dependencies

The Publisher requires the following Python packages:

```
httpx>=0.24.0          # Async HTTP client (fallback mode)
websockets>=12.0       # WebSocket client (default mode, optional)
PyJWT[crypto]>=2.8.0   # JWT token generation with RSA support
cryptography>=41.0.0   # RSA key operations
pydantic>=2.5.0        # Data validation
```

Install with:

```bash
pip install httpx websockets "PyJWT[crypto]" cryptography pydantic
```

**Note:** The `websockets` package is optional. If not installed, the Publisher will automatically use HTTP mode.

## Integration with Existing System

The Publisher is designed to work seamlessly with the existing Odyssey Health system:

- **Compatible with existing `/sensors` endpoint**
- **Uses existing `SensorData` model format**
- **Works with existing JWT verification system**
- **Follows existing error response patterns**
- **Integrates with existing logging infrastructure**

## Performance Considerations

- **Async Operations**: All network operations are asynchronous for high performance
- **Connection Reuse**: HTTP client reuses connections for efficiency
- **Token Caching**: Consider implementing token caching for high-frequency publishing
- **Batch Operations**: For high-volume scenarios, consider batching multiple sensor readings

## Troubleshooting

### Common Issues

1. **KeyLoadError**: Check private key file exists and has correct permissions
2. **Authentication Failed**: Verify publisher configuration on server matches
3. **Connection Error**: Ensure server is running and URL is correct
4. **Timeout**: Increase timeout_seconds or check server performance

### Debug Logging

Enable debug logging to see detailed operation information:

```python
import logging
logging.basicConfig(level=logging.DEBUG)
```

This will show JWT token generation, HTTP requests, and other internal operations.
