# Odyssey Health Manager Deployment Guide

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

The **Odyssey Health Manager** is a distributed health monitoring system designed to aggregate and display health data from multiple Odyssey Health Server instances. It provides real-time monitoring, user management, and comprehensive health dashboards.

### Architecture Components

- **Nginx**: Reverse proxy serving static frontend + API proxy (Port 6500 in production)
- **Frontend**: Astro v5+ with React components (Port 6500 in development)
- **Backend**: Node.js/Express API server with JWT authentication (Port 6501 internal, `/api/*` routes)
- **Redis**: Data storage and caching (Port 6502 in development, internal in production)
- **WebSocket**: Real-time sensor data streaming
- **Docker**: Containerized deployment with health checks

### Production Architecture

```
User Browser → Nginx (port 6500) → Express Backend (internal)
                    ↓
           Static Files (Astro build)
```

In production, all traffic goes through nginx on port 6500:

- Static frontend files are served directly by nginx
- API requests (`/api/*`) are proxied to the Express backend
- The backend is not exposed externally

### Key Features

- JWT-based authentication with role-based access control
- Real-time health monitoring with WebSocket connections
- Mission-based configuration management
- Admin interface for user and server management
- Responsive design for desktop and mobile
- Docker-based deployment with automatic health checks

---

## Prerequisites & Requirements

### System Requirements

- **Operating System**: Linux, macOS, or Windows with WSL2
- **Docker**: Version 20.10+ with Docker Compose
- **Node.js**: Version 22+ (for development setup)
- **Memory**: Minimum 2GB RAM, recommended 4GB+
- **Storage**: Minimum 5GB free space
- **Network**: Ports 6500, 6501, 6502 available

### Network Ports

#### Production (Docker Compose)

| Service | Internal Port | External Port | Purpose                      |
| ------- | ------------- | ------------- | ---------------------------- |
| Nginx   | 6500            | 6500            | Web interface + API proxy    |
| Backend | 6501          | (not exposed) | API server (internal only)   |
| Redis   | 6379          | (not exposed) | Data storage (internal only) |

#### Development

| Service  | Internal Port | External Port | Purpose          |
| -------- | ------------- | ------------- | ---------------- |
| Frontend | 6500          | 6500          | Astro dev server |
| Backend  | 6501          | 6501          | API server       |
| Redis    | 6379          | 6502          | Data storage     |

### Required Software

```bash
# Verify Docker installation
docker --version
docker-compose --version

# Verify Node.js (for development)
node --version  # Should be 22+
npm --version   # Should be 10+
```

---

## Quick Start (Docker Compose)

### 1. Clone and Prepare

```bash
# Clone the repository
git clone <repository-url>
```

### 2. Configure Environment Variables

Configure environment for deployment. See list of environment variables below.

### 3. Deploy with Docker Compose

```bash
# Build and start all services
docker-compose up -d

# Verify all services are running
docker-compose ps

# Check service health
docker-compose logs -f
```

### 4. Verify Deployment

```bash
# Check nginx is serving frontend
curl -f http://localhost/
# Should return HTML content

# Check API proxy works
curl -f http://localhost/api/health
# Should return: {"status":"healthy","timestamp":"..."}

# Check health endpoint
curl -f http://localhost/health
# Should return: {"status":"healthy","timestamp":"..."}

# Check Redis
docker exec odyssey-health-manager-redis redis-cli ping
# Should return: PONG
```

### 5. Access the Application

- **Web Interface**: http://localhost/ (port 6500)
- **API Endpoints**: http://localhost/api/\*
- **Health Check**: http://localhost/health
- **Default Admin**: Username from ADMIN_USERNAME, password from ADMIN_PASSWORD

---

## Development Setup

For team members working on the codebase:

### 1. Install Dependencies

```bash
# Install all workspace dependencies
npm install

# Verify installation
npm run build:shared
```

### 2. Start Development Services

```bash
# Option 1: Use the convenience script
./scripts/start-all-dev.sh

# Option 2: Start services individually
npm run dev:backend   # Backend API server
npm run dev:frontend  # Frontend dev server
```

### 3. Development URLs

- **Frontend Dev Server**: http://localhost:4321
- **Backend Dev Server**: http://localhost:6501
- **Redis**: localhost:6502

### 4. Stop Development Services

```bash
# If using start-all-dev.sh, press Ctrl+C
# Or use the stop script
./scripts/stop-all-dev.sh
```

---

## Configuration Guide

### Environment Variables

#### Backend Configuration

| Variable               | Default                                     | Description                 |
| ---------------------- | ------------------------------------------- | --------------------------- |
| `NODE_ENV`             | `production`                                | Environment stage           |
| `PORT`                 | `6501`                                      | Backend server port         |
| `REDIS_URL`            | `redis://odyssey-health-manager-redis:6379` | Redis connection            |
| `FRONTEND_URL`         | `http://localhost:6500`                     | Frontend URL for CORS       |
| `ADMIN_USERNAME`       | -                                           | Initial admin username      |
| `ADMIN_PASSWORD`       | -                                           | Initial admin password      |
| `JWT_EXPIRATION_HOURS` | `24`                                        | JWT token expiration        |
| `BCRYPT_ROUNDS`        | `12`                                        | Password hashing rounds     |
| `ALLOW_USER_SIGNUP`    | `true`                                      | Allow new user registration |
| `LOG_LEVEL`            | `info`                                      | Logging level               |

#### Frontend Configuration

| Variable      | Default                                      | Description       |
| ------------- | -------------------------------------------- | ----------------- |
| `NODE_ENV`    | `production`                                 | Environment stage |
| `BACKEND_URL` | `http://odyssey-health-manager-backend:6501` | Backend API URL   |

### JWT Authentication Setup

The system uses RS256 JWT tokens with automatic key generation:

```bash
# Keys are automatically generated in Docker volumes
# Location: backend_keys volume -> /app/keys/
# - private.key (RSA private key)
# - public.key (RSA public key)
```

### Admin User Bootstrap

Set environment variables to automatically create an admin user:

```bash
# In services/backend/.env.production
ADMIN_USERNAME=admin
ADMIN_PASSWORD=SecurePassword123!
```

The admin user will be created automatically on first startup if it doesn't exist.

---

## Post-Deployment Setup

### 1. Initial Admin Login

1. Navigate to http://localhost:6500
2. Use the admin credentials from your environment variables
3. You should see the admin interface upon login

### 2. User Management

As an admin, you can:

- **Create Users**: Add new team members with appropriate roles
- **Assign Roles**: Admin, TrustedUser, or ReadOnlyUser
- **Reset Passwords**: Reset passwords for any user
- **Delete Users**: Remove users (cannot delete yourself)

### 3. Server Configuration

1. Navigate to **Admin** → **Server Management**
2. Add Odyssey Health Server instances:
   - Click "Add Server"
   - Enter server URL and port
   - Test connection
   - Bootstrap server if needed (requires bootstrap token)

### 4. Mission Setup

1. Go to **Missions** page
2. Create your first mission:
   - Click "Create New Mission"
   - Enter mission name and description
   - Configure health checks and publishers
   - Save and activate mission

---

## Troubleshooting

### Common Issues

#### 1. Services Won't Start

```bash
# Check Docker status
docker-compose ps

# View logs for specific service
docker-compose logs frontend
docker-compose logs backend
docker-compose logs redis

# Restart specific service
docker-compose restart backend
```

#### 2. Port Conflicts

```bash
# Check what's using the ports
sudo netstat -tulpn | grep :6500
sudo netstat -tulpn | grep :6501
sudo netstat -tulpn | grep :6502

# Stop conflicting services or change ports in docker-compose.yml
```

#### 3. Redis Connection Issues

```bash
# Test Redis connectivity
docker exec odyssey-health-manager-redis redis-cli ping

# Check Redis logs
docker-compose logs redis

# Restart Redis
docker-compose restart redis
```

#### 4. JWT Authentication Problems

```bash
# Check if keys are generated
docker exec odyssey-health-manager-backend ls -la /app/keys/

# View backend logs for JWT errors
docker-compose logs backend | grep -i jwt

# Restart backend to regenerate keys
docker-compose restart backend
```

#### 5. Frontend Build Issues

```bash
# Rebuild frontend container
docker-compose build frontend
docker-compose up -d frontend

# Check frontend logs
docker-compose logs frontend
```

### Health Check Commands

```bash
# Overall system health
curl -f http://localhost:6500 && echo "Frontend OK"
curl -f http://localhost:6501/system/health && echo "Backend OK"
docker exec odyssey-health-manager-redis redis-cli ping && echo "Redis OK"

# Detailed backend health
curl -s http://localhost:6501/system/health

# Check Docker container health
docker-compose ps
```

### Log Analysis

```bash
# View all logs
docker-compose logs -f

# View specific service logs
docker-compose logs -f backend
docker-compose logs -f frontend
docker-compose logs -f redis

# View logs with timestamps
docker-compose logs -f -t

# View last 100 lines
docker-compose logs --tail=100
```

---

### 3. User Access Control

- **Admin**: Full system access, user management
- **TrustedUser**: Can manage missions and servers
- **ReadOnlyUser**: View-only access to mission dashboards

---

## Support and Additional Resources

- **Frontend**: Astro documentation, React components
- **Backend**: Express.js, JWT authentication
- **Database**: Redis commands and configuration
- **Testing**: Vitest for unit and integration testing

---

**Last Updated**: September 5, 2025  
**Version**: 0.0.1
