# Odyssey Health Server Deployment Guide

## Table of Contents

1. [System Overview](#system-overview)
2. [Prerequisites & Requirements](#prerequisites--requirements)
3. [Quick Start (Docker Compose)](#quick-start-docker-compose)
4. [Development Setup](#development-setup)
5. [Configuration Guide](#configuration-guide)
6. [Post-Deployment Setup](#post-deployment-setup)
7. [Troubleshooting](#troubleshooting)
8. [Maintenance & Operations](#maintenance--operations)
9. [Security Considerations](#security-considerations)

---

## System Overview

The **Odyssey Health Server** is a high-performance distributed health monitoring system designed to ingest sensor data at scale and perform real-time health check computations. It serves as the core data processing engine for the Odyssey Health ecosystem.

Any number of Odyssey Health Server instances can be installed and configured to meet the operational needs of the system being monitored.

The Odyssey Health Server is headless and has no graphical user interface. All Odyssey Health Servers can be configured and monitored remotely using Odyssey Health Manager instances. Odyssey Health Manager instances provide a powerful web-based user interface to anyone with a web browser, network access to the Manager, and access credentials.

### Architecture Components

Each Odyssey Health Server instance is comprised of the following components:

- **Odyssey Server**: FastAPI-based HTTP/HTTPS/Websocket API for sensor data ingestion, broadcasting, and health check orchestration
- **Health Check Worker**: Scalable health check computation engine
- **Redis**: In-memory caching, message queuing, and storage
- **Influx Publisher**: Optional container that subscribes to sensor data and publishes to an InfluxDB database
- **InfluxDB**: Optional time-series database for archiving published sensor data

### Key Features

- High-throughput sensor data ingestion (thousands of requests/second)
- Real-time WebSocket streaming with PING/PONG latency monitoring
- JWT-based authentication for managers and publishers
- Scalable health check processing with multiple worker instances
- Self-health monitoring with performance metrics
- Docker-based deployment with automatic health checks

## Prerequisites & Requirements

### System Requirements

- **Operating System**: Linux, macOS, or Windows with WSL2
- **Docker**: Version 20.10+ with Docker Compose
- **Python**: Version 3.11+ (for development setup)
- **Memory**: Minimum 4GB RAM, recommended 8GB+ for high throughput
- **Storage**: Minimum 10GB free space for data persistence

### Network Ports

| Service          | Internal Port | External Port | Purpose                  |
| ---------------- | ------------- | ------------- | ------------------------ |
| Odyssey Server   | 8000          | 8000          | API and WebSocket        |
| Redis            | 6379          | 6379          | Message queue and cache  |
| InfluxDB         | 8086          | 8086          | Time-series database     |
| Health Workers   | -             | -             | Internal processing only |
| Influx Publisher | -             | -             | Internal service         |

### Required Software

```bash
# Verify Docker installation
docker --version
docker-compose --version

# Verify Python (for development)
python --version  # Should be 3.11+
pip --version
```

---

## Quick Start (Docker Compose)

### 1. Clone and Prepare

```bash
# Clone the repository
git clone <repository-url>
```

### 2. Configure Environment Variables

Check environment variables in docker-compose.prod.yml for odyssey-server service. See table below.

### 3. Deploy

#### Option 1: Using Docker Compose

```bash
# Build and start all services
docker-compose up -d

# Verify all services are running
docker-compose ps

# Check service health
docker-compose logs -f
```

#### Option 2: Using Scripts

```bash
# Open scripts directory
cd scripts

# Start all services
./start-all-prod.sh
```

### 4. Verify Deployment

```bash
# Check Odyssey Server health
curl -f http://localhost:8000/system/health
# Should return: {"status":"healthy","timestamp":"...","version":"..."}

# Check Redis connectivity
docker exec odyssey-health-server-redis redis-cli ping
# Should return: PONG

# Check InfluxDB health
curl -f http://localhost:8086/ping
# Should return: 204 No Content
```

---

## Development Setup

For team members working on the codebase:

### 1. Install Dependencies

```bash
# Install Python dependencies
cd services/odyssey-server
pip install -r requirements.txt

# Install shared dependencies
cd ../../
pip install -e shared/
```

### 2. Start Development Services

```bash
# Option 1: Use Docker Compose with development overrides
docker-compose -f docker-compose.yml -f docker-compose.dev.yml up --build

# Option 2: Start services individually for debugging and hot reloading of code
cd scripts
./start-all-dev.sh
```

### 3. Development URLs

- **Odyssey Server**: http://localhost:8000
- **Redis**: localhost:6379
- **InfluxDB**: http://localhost:8086

### 4. Stop Development Services

```bash
# If using Docker Compose
docker-compose -f docker-compose.yml -f docker-compose.dev.yml down

# Or use the convenience script
./scripts/stop-all-dev.sh
```

---

## Configuration Guide

### Environment Variables

#### Odyssey Server Configuration

| Variable                     | Default                  | Description                          |
| ---------------------------- | ------------------------ | ------------------------------------ |
| `SERVER_ID`                  | `odyssey-server`         | Odyssey Server ID string             |
| `REDIS_URL`                  | `redis://localhost:6379` | Redis connection string              |
| `LOG_LEVEL`                  | `INFO`                   | Logging level (DEBUG, INFO, WARNING) |
| `SERVER_HOST`                | `0.0.0.0`                | Server bind address                  |
| `SERVER_PORT`                | `8000`                   | Server port                          |
| `MAX_WEBSOCKET_CONNECTIONS`  | `1000`                   | Maximum WebSocket connections        |
| `PING_INTERVAL_SECONDS`      | `30`                     | WebSocket ping interval              |
| `ADMIN_BOOTSTRAP_TOKEN`      | `ODYSSEY`                | Bootstrap token for initial setup    |
| `BOOTSTRAP_TIMEOUT_HOURS`    | `24`                     | Bootstrap mode timeout               |
| `PUBLISHER_SECURITY_ENABLED` | `false`                  | Enable publisher JWT authentication  |
| `PUBLISHER_CONFIG_FILE`      | `config/publishers.json` | Publisher configuration file         |
| `MANAGER_CONFIG_FILE`        | `config/managers.json`   | Manager configuration file           |
| `JWT_CACHE_TTL_SECONDS`      | `3900`                   | JWT cache TTL (65 minutes)           |
| `JWT_MAX_AGE_SECONDS`        | `3600`                   | JWT maximum age (60 minutes)         |
| `BCRYPT_ROUNDS`              | `12`                     | Password hashing rounds              |

#### InfluxDB Configuration

| Variable          | Default                   | Description                   |
| ----------------- | ------------------------- | ----------------------------- |
| `INFLUXDB_URL`    | `http://localhost:8086`   | InfluxDB server URL           |
| `INFLUXDB_TOKEN`  | `odyssey-token-123456789` | InfluxDB authentication token |
| `INFLUXDB_ORG`    | `odyssey`                 | InfluxDB organization         |
| `INFLUXDB_BUCKET` | `sensor_data`             | InfluxDB bucket name          |

### Manager Authentication Setup

For security, each Odyssey Health Server must be configured with the public key for every Odyssey Health Manager instance that requires access.

#### Option 1: Bootstrap Method

The easiest way to configure a new Odyssey Health Server instance is to utilize the bootstrap method. If the server was started with the 'ADMIN_BOOTSTRAP_TOKEN' environment variable, an Admin user logged into an Odyssey Health Manager can use the bootstrap token to grant itself access to the Odyssey Health Server.

The user can accomplish this by:

1. logging in to the Odyssey Health Manager as an Admin user,
2. navigating to the /admin page,
3. clicking on the "Server Management" section,
4. clicking on the "Select a Server" dropdown,
5. clicking on the "+ Add a Server" option,
6. giving the server a name and entering it's IP and port number,
7. clicking the "Add Server" button,
8. and then entering the server's bootstrap token.

If successful, the Odyssey Server will receive the Manager's public key information, configure it as a trusted Manager, and grant it full API access.

The user can then continue to configure other Trusted Managers and Publishers, if so desired.

_This procedure will only work if the ADMIN_BOOTSTRAP_TOKEN environment variable was set and it has not been more than BOOTSTRAP_TIMEOUT_HOURS since the server was originally started._

#### Option 2: Manually Edit the Managers Configuration File

Trusted Managers may also be configured by editing the config file specified by the MANAGER_CONFIG_FILE environment variable, which defaults to 'config/managers.json'.

The configuration file has the following format:

```json
[
  {
    "id": "manager_dev",
    "name": "Development Manager",
    "description": "Manager for development environment",
    "publicKey": "-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----",
    "createdAt": "2025-09-05T05:23:27.552569",
    "updatedAt": "2025-09-05T05:23:27.552569"
  }
]
```

This information can all be obtained by logging into Odyssey Health Manager as an Admin user, navigating to the /admin page, and clicking on the "Security" section.

- The id property MUST be equal to the Odyssey Health Manager's HEALTH_MANAGER_ID environment variable setting.
- The publicKey property MUST be equal to the Odyssey Health Manager's public key.
- **Note** that this file expects an **ARRAY** of one or more managers.

### Publisher Configuration

If PUBLISHER_SECURITY_ENABLED=true on the Odyssey Health Server, it will only accept sensor data from Trusted Publishers. Trusted Publishers must be configured at the server similar to how Manager instances are configured. The server must know the unique ID, public key, and sensor IDs for every publisher.

#### Option 1: Odyssey Health Manager Admin Panel

The easiest way to add Trusted Publishers to an Odyssey Health Server is to the use the Odyssey Health Manager Admin Panel. Simply navigate to "Server Management" and connect to the Odyssey Server needing configured. Then, click on the "Publishers" subsection to list, add, edit, and delete Trusted Publishers.

#### Option 2: Manually Edit the Publishers Configuration File

Trusted Publishers may also be configured by editing the config file specified by the PUBLISHER_CONFIG_FILE environment variable, which defaults to 'config/publishers.json'.

The configuration file has the following format:

```json
[
  {
    "id": "sensor_publisher_1",
    "name": "Primary Sensor Publisher",
    "description": "Main sensor data publisher",
    "sensorIds": ["engine_rpm", "temperature", "pressure"],
    "publicKey": "-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----",
    "createdAt": "2025-09-05T05:23:27.552569",
    "updatedAt": "2025-09-05T05:23:27.552569"
  }
]
```

### Sensor Data Format

All incoming sensor data must follow this JSON format:

```json
{
  "SensorId": "engine_rpm",
  "Time": "1981-05-13T15:30:27.123456Z",
  "Tags": {
    "uxv_id": "black",
    "engine_id": "port"
  },
  "Fields": {
    "rpm": 3450
  }
}
```

---

## Health Check Repository

Each Odyssey Health Manager can be configured with as many users as desired. Each user can maintain their own organized repository of Health Check definitions via the User Settings Panel. Each user's Health Check Repository is persisted to Redis. Users are encouraged to export their repository to a JSON config file to prevent loss of data.

## Missions

Each Manager user can configure as many Missions as desired. Mission configurations define the Odyssey Servers to use, the Health Checks to perform, and the Dashboards to monitor and manage that specific mission. Each user can have only 1 active mission running at a given time.

---

## Troubleshooting

### Common Issues

#### 1. Services Won't Start

```bash
# Check Docker status
docker-compose ps

# View logs for specific service
docker-compose logs odyssey-server
docker-compose logs health-check-worker
docker-compose logs influx-publisher
docker-compose logs redis
docker-compose logs influxdb

# Restart specific service
docker-compose restart odyssey-server
```

#### 2. Port Conflicts

```bash
# Check what's using the ports
sudo netstat -tulpn | grep :8000
sudo netstat -tulpn | grep :6379
sudo netstat -tulpn | grep :8086

# Stop conflicting services or change ports in docker-compose.yml
```

#### 3. Redis Connection Issues

```bash
# Test Redis connectivity
docker exec odyssey-health-server-redis redis-cli ping

# Check Redis logs
docker-compose logs redis

# Monitor Redis operations
docker exec odyssey-health-server-redis redis-cli monitor

# Restart Redis
docker-compose restart redis
```

#### 4. JWT Authentication Problems

```bash
# Clear JWT cache
docker exec odyssey-health-server-redis redis-cli FLUSHDB

# Restart Odyssey Server
docker-compose restart odyssey-server
```

#### 5. InfluxDB Connection Issues

```bash
# Test InfluxDB connectivity
curl -f http://localhost:8086/ping

# Check InfluxDB logs
docker-compose logs influxdb

# Restart InfluxDB
docker-compose restart influxdb
```

#### 6. High CPU/Memory Usage

```bash
# Monitor container resources
docker stats

# Monitor Redis queue depth
docker exec odyssey-health-server-redis redis-cli llen sensor_data_queue

# Scale health check workers
docker-compose up -d --scale health-check-worker=4
```

### Health Check Commands

```bash
# Overall system health
curl -f http://localhost:8000/system/health && echo "Odyssey Server OK"
curl -f http://localhost:8086/ping && echo "InfluxDB OK"
docker exec odyssey-health-server-redis redis-cli ping && echo "Redis OK"

# Check Docker container health
docker-compose ps
```

---

## Security Considerations

### 1. Production Security Checklist

- [ ] Change default bootstrap token
- [ ] Enable HTTPS with proper certificates
- [ ] Configure manager authentication with unique RSA keys
- [ ] Enable publisher security if using external publishers
- [ ] Regular security updates for all components
- [ ] Monitor authentication logs for suspicious activity
- [ ] Implement network segmentation
- [ ] Enable Redis authentication
- [ ] Secure InfluxDB with authentication tokens
- [ ] Regular backup encryption

### 2. JWT Authentication Security

```bash
# Generate secure RSA key pair for managers
openssl genrsa -out private.key 2048
openssl rsa -in private.key -pubout -out public.key

# Verify JWT token structure
echo "your-jwt-token" | cut -d. -f2 | base64 -d | jq .

# Monitor JWT authentication attempts
docker-compose logs odyssey-server | grep "🔐 JWT"
```

### 3. Network Security

```bash
# Example firewall rules (UFW)
sudo ufw allow ssh
sudo ufw allow 443/tcp   # HTTPS
sudo ufw allow from 10.0.0.0/8 to any port 8000  # Internal API access
sudo ufw deny 8000/tcp   # Block external API access
sudo ufw deny 6379/tcp   # Block external Redis access
sudo ufw deny 8086/tcp   # Block external InfluxDB access
sudo ufw enable
```

---

## Support and Additional Resources

### Getting Help

1. **Check Logs**: Always start with `docker-compose logs`
2. **Health Checks**: Use the provided health check commands
3. **Performance Metrics**: Monitor `/metrics` endpoint
4. **Documentation**: Refer to this guide and API documentation at `/docs`
5. **Issue Tracking**: Report bugs through your team's issue tracking system

### Development Resources

- **FastAPI**: Official FastAPI documentation
- **Redis**: Redis commands and configuration
- **InfluxDB**: InfluxDB 2.x documentation
- **Docker**: Docker and Docker Compose documentation

---

**Last Updated**: September 5, 2025  
**Version**: 0.0.1
