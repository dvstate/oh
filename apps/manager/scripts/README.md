# Odyssey Health Manager Scripts

This directory contains scripts for managing the development and production environments for the Odyssey Health Manager application.

## Scripts Overview

### Build Validation Scripts

- **`clean-all.sh`** - Removes all build artifacts and dependencies to simulate a fresh clone
- **`test-clean-build.sh`** - Validates that everything builds correctly from a clean state
- **`validate-shared-build.sh`** - Validates the shared package build structure

### Development Scripts

- **`start-all-dev.sh`** - Starts all services (Redis, Backend, Frontend) with health checks and support for live code reloading
- **`start-redis-dev.sh`** - Starts Redis container on port 6502
- **`start-backend-dev.sh`** - Starts Node.js/Express backend on port 6501 with support for live code reloading
- **`start-frontend-dev.sh`** - Starts Astro/React frontend on port 6500 with support for live code reloading
- **`stop-all-dev.sh`** - Stops all services in the correct order
- **`stop-redis-dev.sh`** - Stops and removes Redis container
- **`stop-backend-dev.sh`** - Stops backend Node.js process
- **`stop-frontend-dev.sh`** - Stops frontend Node.js process

### Production Scripts

- **`start-all-prod.sh`** - Starts all services using Docker Compose with health monitoring
- **`stop-all-prod.sh`** - Stops all services using Docker Compose with cleanup options

## Usage

### Build Validation

#### Test complete build from clean state:

```bash
# Full validation including Docker builds (recommended before committing)
./scripts/test-clean-build.sh

# Quick validation without Docker builds (faster for local testing)
./scripts/test-clean-build.sh --quick
```

#### Clean all build artifacts manually:

```bash
# Clean build artifacts and node_modules
./scripts/clean-all.sh

# Also clean npm cache
./scripts/clean-all.sh --cache
```

**When to use build validation:**

- Before committing changes to Dockerfiles, package.json, or build scripts
- When adding or modifying workspace packages
- After updating TypeScript configurations
- When troubleshooting build issues reported by other developers

**Why it matters:**
Local development can mask build issues because of cached state. Docker builds start from scratch and expose dependency resolution problems that might not appear locally. Running `test-clean-build.sh` ensures your changes work for other developers cloning the repository.

### Development Mode

#### Start all development services:

```bash
./scripts/start-all-dev.sh
```

#### Stop all development services:

```bash
./scripts/stop-all-dev.sh
```

#### Start individual development services:

```bash
./scripts/start-redis-dev.sh
./scripts/start-backend-dev.sh
./scripts/start-frontend-dev.sh
```

#### Stop individual development services:

```bash
./scripts/stop-redis-dev.sh
./scripts/stop-backend-dev.sh
./scripts/stop-frontend-dev.sh
```

### Production Mode

#### Start all production services:

```bash
./scripts/start-all-prod.sh
```

#### Stop all production services:

```bash
./scripts/stop-all-prod.sh
```

#### Stop with cleanup options:

```bash
# Remove data volumes (WARNING: Deletes all data!)
./scripts/stop-all-prod.sh --remove-volumes

# Remove built images
./scripts/stop-all-prod.sh --remove-images

# Both options
./scripts/stop-all-prod.sh --remove-volumes --remove-images
```

## Features & Improvements

### Development Scripts

1. **PID Tracking**: Backend and frontend scripts track process IDs in `.backend.pid` and `.frontend.pid` files for reliable process management.

2. **Container Cleanup**: Redis start script checks for and removes existing containers before starting a new one.

3. **Health Checks**: The `start-all-dev.sh` script includes comprehensive health checks for all services with retry logic.

4. **Graceful Shutdown**: Stop scripts attempt graceful termination before forcing kill, with timeout handling.

5. **Port Verification**: Stop scripts check both PID files and ports to ensure complete cleanup.

6. **Orphan Process Cleanup**: Stop scripts clean up any orphaned Node.js processes.

### Production Scripts

1. **Docker Compose Integration**: Uses Docker Compose for container orchestration and management.

2. **Pre-flight Checks**: Validates Docker, Docker Compose, and daemon availability before starting.

3. **Health Monitoring**: Monitors built-in health checks defined in docker-compose.yml with 5-minute timeout.

4. **Automatic Rollback**: Stops and cleans up services if any fail to start properly.

5. **Graceful Shutdown**: Uses `docker-compose down` with 30-second timeout, falls back to force kill if needed.

6. **Volume Management**: Preserves data volumes by default, with optional removal via `--remove-volumes`.

7. **Image Cleanup**: Optional removal of built images via `--remove-images` flag.

8. **Network Management**: Properly handles custom Docker networks and cleanup.

### Error Handling

- All scripts use `set -e` for immediate exit on errors
- Comprehensive error messages and status indicators
- Cleanup traps to handle interruptions (Ctrl+C)
- Timeout management to prevent hanging
- Verification steps to confirm successful operations

### Service Dependencies

The scripts respect service dependencies:

- Redis must start before Backend
- Backend should be available before Frontend
- Stopping occurs in reverse order

## Port Configuration

- **Frontend**: http://localhost:6500
- **Backend**: http://localhost:6501
- **Redis**: localhost:6502 (mapped from internal 6379)

## Troubleshooting

### Development Mode

#### Check if services are running:

```bash
# Check Docker containers
docker ps | grep odyssey

# Check ports
lsof -i:6500  # Frontend
lsof -i:6501  # Backend
lsof -i:6502  # Redis
```

#### Clean up stale PID files:

```bash
rm -f .frontend.pid .backend.pid
```

#### Force stop all development services:

```bash
./scripts/stop-all-dev.sh
# If that doesn't work, manually:
docker stop odyssey-health-manager-redis
pkill -f "node.*services/frontend"
pkill -f "node.*services/backend"
```

### Production Mode

#### Check production services:

```bash
# Check all containers
docker-compose ps

# Check specific service logs
docker-compose logs frontend
docker-compose logs backend
docker-compose logs redis

# Follow logs in real-time
docker-compose logs -f
```

#### Force stop production services:

```bash
# Graceful stop
docker-compose down

# Force stop with cleanup
docker-compose down --timeout 10
docker-compose kill
docker-compose rm -f

# Remove everything including volumes (WARNING: Deletes data!)
docker-compose down -v --rmi all
```

#### Check Docker system resources:

```bash
# View system usage
docker system df

# Clean up unused resources
docker system prune

# Clean up everything (WARNING: Removes all unused Docker resources!)
docker system prune -a --volumes
```

## Notes

- The scripts automatically detect the project root directory
- All scripts are idempotent - safe to run multiple times
- PID files are stored in the project root directory
- Redis data is persisted in a Docker volume named `redis_data`
