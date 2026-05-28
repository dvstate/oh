# Technical Context

## Development Environment

### Devcontainer Configuration

- **Base Image**: `mcr.microsoft.com/devcontainers/python:3.11-bookworm`
- **Container Name**: "Odyssey Health Server"
- **User**: `vscode` (non-root user with Docker access)
- **Docker Pattern**: Docker-outside-of-Docker (uses host Docker daemon via socket)

### Key Features Enabled

- **Docker-outside-of-Docker**: Uses `ghcr.io/devcontainers/features/docker-outside-of-docker:1`
  - Provides Docker CLI + Compose v2 that talks to host's Docker daemon
  - No Docker-in-Docker overhead
  - Moby: false (uses Docker CE)
  - BuildKit and Compose v2 included
- **Git**: `ghcr.io/devcontainers/features/git:1`
- **Node.js**: `ghcr.io/devcontainers/features/node:1` (v20, for tooling)
- **SSH Integration**: Host SSH keys mounted to `/home/vscode/.ssh`
- **Port Forwarding**: Pre-configured ports (3000, 3001, 3002, 5000, 8000, 8080, 8087, 9000)
- **Port Labels**: Odyssey Server API (8000), InfluxDB (8087), Redis (6379), Python Debugger (5678)

### Pre-installed VS Code Extensions

- `ms-vscode.vscode-docker` - Docker support
- `ms-vscode-remote.remote-containers` - Dev Containers
- `ms-python.python` - Python development
- `ms-vscode.vscode-json` - JSON support
- `redhat.vscode-yaml` - YAML support
- `ms-vscode.vscode-typescript-next` - TypeScript support
- `bradlc.vscode-tailwindcss` - Tailwind CSS support
- `esbenp.prettier-vscode` - Code formatting

### Container Configuration

- **Capabilities**: `SYS_PTRACE` for debugging
- **Security**: `seccomp:unconfined` for Docker operations
- **Network**: `--network=bridge` for Docker networking (devcontainer itself; compose services use `odyssey-health-network`)
- **Environment Variables**: `DOCKER_BUILDKIT=0` (disabled to prevent corporate network SSL issues)
- **Shell**: Bash as default terminal profile
- **postStartCommand**: `sudo chmod 666 /var/run/docker.sock` for Docker socket access

## Technology Stack

### Core Technologies (Implemented)

- **Python 3.11+**: Primary programming language for all services
- **FastAPI**: High-performance async web framework for HTTP services
- **Pydantic**: Data validation and serialization with type hints
- **Redis**: Message queuing and caching layer
- **InfluxDB**: Time-series database for sensor data storage
- **WebSockets**: Real-time bidirectional communication
- **Docker**: Containerization platform
- **Docker Compose**: Multi-container orchestration

### Service-Specific Dependencies

#### Odyssey Server

- `fastapi==0.104.1` - Web framework
- `uvicorn[standard]==0.24.0` - ASGI server
- `websockets==12.0` - WebSocket support
- `redis==5.0.1` - Redis client
- `pydantic==2.5.0` - Data validation
- `python-multipart==0.0.6` - Form data support
- `PyJWT==2.8.0` - JWT token handling for publisher authentication
- `cryptography==41.0.7` - RSA key operations and cryptographic functions

#### Health Check Worker

- `redis==5.0.1` - Redis client for queue processing
- `pydantic==2.5.0` - Data validation and models

#### Health Check Server

- `fastapi==0.104.1` - Web framework
- `uvicorn[standard]==0.24.0` - ASGI server
- `redis==5.0.1` - Redis client
- `pydantic==2.5.0` - Data validation

#### Influx Publisher

- `influxdb-client==1.38.0` - InfluxDB integration
- `websockets==12.0` - WebSocket client
- `pydantic==2.5.0` - Data validation

### Infrastructure Components

#### Redis Configuration

- **Image**: `redis:7-alpine`
- **Port**: 6379
- **Features**: Persistence enabled with appendonly mode
- **Usage**: Message queuing and health check result caching

#### InfluxDB Configuration

- **Image**: `influxdb:2.7`
- **Port**: 8086
- **Organization**: odyssey
- **Bucket**: sensor_data
- **Authentication**: Token-based with admin setup

## Architecture Patterns

### Microservices Architecture

- **Service Isolation**: Each component runs in its own container
- **Independent Scaling**: Services can be scaled independently
- **Fault Tolerance**: Service failures don't cascade to other components
- **Technology Flexibility**: Each service can use optimal technology stack

### Communication Patterns

#### REST APIs

- **Protocol**: HTTP/HTTPS
- **Data Format**: JSON with Pydantic validation
- **Error Handling**: Standardized HTTP status codes and error responses
- **Documentation**: Automatic OpenAPI/Swagger documentation

#### WebSocket Streaming

- **Protocol**: WebSocket over HTTP
- **Message Format**: JSON with structured message types
- **Latency Monitoring**: PING/PONG mechanism for round-trip time measurement
- **Connection Management**: Automatic cleanup of disconnected clients

#### Message Queuing

- **Technology**: Redis Lists for FIFO queuing
- **Pattern**: Producer-consumer with multiple workers
- **Reliability**: At-least-once delivery semantics
- **Scalability**: Multiple consumer instances supported

### Data Flow Architecture

```
External Sensors → Odyssey Server → Redis Queue → Health Check Workers
                        ↓                              ↓
                   WebSocket Stream              Redis Cache
                        ↓                              ↓
                   Influx Publisher          Health Check Server
                        ↓                              ↓
                     InfluxDB                  External UI Clients
```

### Performance Patterns

#### Asynchronous Processing

- **FastAPI**: Async/await throughout for non-blocking I/O
- **Background Tasks**: Non-critical operations moved to background
- **Connection Pooling**: Efficient database and Redis connections
- **Batch Processing**: InfluxDB writes batched for optimal performance

#### Caching Strategy

- **Redis Caching**: Health check results cached for fast retrieval
- **In-Memory Metrics**: Performance metrics stored in circular buffers
- **Connection Reuse**: WebSocket connections maintained for streaming

#### Monitoring and Observability

- **Self-Health Monitoring**: Built-in performance metrics collection
- **Structured Logging**: Consistent logging format across services
- **Health Endpoints**: Container health checks for orchestration
- **Metrics Exposure**: Performance metrics available via REST API

## Data Models and Schemas

### Core Data Structures

#### SensorData

```python
{
    "SensorId": "string",
    "Time": "ISO8601 timestamp",
    "Tags": {"key": "value"},
    "Fields": {"metric": "value"}
}
```

#### HealthCheckRule

```python
{
    "id": "string",
    "type": "PERCENT|BOOL|SCORE",
    "prettyName": "string",
    "prettyDesc": "string",
    "defaultValue": "any",
    "scoringMethod": "AS_REPORTED|RULE_BASED",
    "scoringCriteria": [...],
    "groupId": "string"
}
```

#### HealthCheckResult

```python
{
    "health_check_id": "string",
    "value": "any",
    "timestamp": "ISO8601 timestamp",
    "sensor_data_timestamp": "ISO8601 timestamp",
    "group_id": "string"
}
```

### Rule Engine Specifications

#### Rule Operators

- `LessThan`: Numeric comparison (<)
- `GreaterThan`: Numeric comparison (>)
- `EqualTo`: Exact value matching
- `NotEqualTo`: Value inequality
- `AgeOlderThan`: Time-based comparison (seconds)

#### Health Check Types

- `PERCENT`: Percentage values (0-100)
- `BOOL`: Boolean true/false values
- `SCORE`: Numeric score values

#### Scoring Methods

- `AS_REPORTED`: Use sensor value directly
- `RULE_BASED`: Apply rules to determine health value

## Container Architecture

### Service Containers

#### Base Configuration

- **Base Image**: `python:3.11-slim`
- **Working Directory**: `/app`
- **User**: Non-root for security
- **Dependencies**: System packages (gcc) for Python compilation

#### Build Optimization

- **Layer Caching**: Requirements installed before code copy
- **Multi-stage Builds**: Potential for production optimization
- **Shared Dependencies**: Common libraries in shared volume

#### Runtime Configuration

- **Environment Variables**: Configuration via environment
- **Health Checks**: HTTP endpoints for container health
- **Logging**: Structured output to stdout/stderr
- **Signal Handling**: Graceful shutdown support

### Orchestration

#### Docker Compose Features

- **Service Dependencies**: Proper startup ordering with health checks
- **Network Isolation**: Custom network for service communication
- **Volume Management**: Persistent storage for databases
- **Environment Configuration**: Centralized environment variable management

#### Service Discovery

- **DNS Resolution**: Services accessible by container name
- **Port Mapping**: External access to web services
- **Internal Communication**: Container-to-container networking

## Security Considerations

### Container Security

- **Non-root Users**: All services run as non-privileged users
- **Minimal Images**: Slim base images to reduce attack surface
- **Dependency Management**: Pinned versions for reproducibility
- **Secret Management**: Environment variables for sensitive data

### Network Security

- **Internal Networks**: Services communicate on isolated Docker network
- **Port Exposure**: Only necessary ports exposed to host
- **TLS Ready**: Architecture supports TLS termination at load balancer

### Data Security

- **Input Validation**: Pydantic models validate all input data
- **Error Handling**: Sensitive information not exposed in error messages
- **Logging**: No sensitive data logged in plain text

## Performance Characteristics

### Throughput Capabilities

- **Odyssey Server**: Designed for thousands of requests per second
- **Response Times**: Sub-millisecond for sensor data ingestion
- **WebSocket Connections**: Hundreds of concurrent connections supported
- **Worker Scaling**: Multiple Health Check Worker instances

### Resource Requirements

- **CPU**: Async architecture minimizes CPU blocking
- **Memory**: Circular buffers prevent unbounded memory growth
- **Storage**: Redis and InfluxDB provide persistent storage
- **Network**: Efficient JSON serialization for data transfer

### Monitoring Metrics

- **Request Processing Time**: Tracked per request
- **Network Latency**: Calculated from sensor timestamps
- **WebSocket Latency**: PING/PONG round-trip measurement
- **Queue Depth**: Redis queue length monitoring

## Development Workflow

### Local Development

- **Devcontainer**: Consistent development environment
- **Docker-in-Docker**: Container building and testing
- **Hot Reload**: FastAPI development servers with auto-reload
- **Testing**: Comprehensive integration test suite

### Code Organization

- **Shared Libraries**: Common code in `/shared` directory
- **Service Isolation**: Each service in separate directory
- **Configuration Management**: Environment-based configuration
- **Documentation**: Inline documentation and README files

### Quality Assurance

- **Type Checking**: Pydantic models provide runtime type validation
- **Error Handling**: Comprehensive exception handling
- **Logging**: Structured logging for debugging and monitoring
- **Testing**: Integration tests verify end-to-end functionality

The technical foundation provides a robust, scalable, and maintainable platform for the Odyssey Health distributed monitoring system.
