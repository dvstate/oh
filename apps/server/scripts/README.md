# Odyssey Health Management Scripts

This directory contains Server-only shell scripts for managing Odyssey Health
Server Docker Compose environments. Prefer the monorepo root `pnpm` commands
for day-to-day development.

## Preferred Monorepo Commands

Run these from the repository root:

```bash
pnpm server:dev
pnpm server:dev:all
pnpm server:dev:all:stop
pnpm server:build
pnpm server:test
pnpm compose:up
pnpm compose:down
```

`pnpm server:dev` and `pnpm server:dev:all` currently start the same
containerized Server development environment. It uses Docker Compose for Redis,
InfluxDB, the Server API, and workers. Source code is bind-mounted into the
containers, and the FastAPI API runs with reload enabled, so normal Server API
code changes are picked up without rebuilding the image.

## Build Validation Scripts

Scripts to ensure Docker builds work from a clean state, preventing issues for other developers.

### `clean-all.sh` - Remove All Build Artifacts

Removes all Python build artifacts to simulate a fresh repository clone.

**Usage:**

```bash
# Clean all build artifacts
./scripts/clean-all.sh

# Also clean Docker images and containers
./scripts/clean-all.sh --docker
```

**What gets removed:**

- Python cache (`__pycache__/`, `*.pyc`, `*.pyo`)
- Build artifacts (`build/`, `dist/`, `*.egg-info/`)
- Test artifacts (`.pytest_cache/`, `.coverage`, `.tox/`)
- Type checking cache (`.mypy_cache/`, `.ruff_cache/`)
- Docker artifacts (with `--docker` flag - includes confirmation for volumes)

**What is preserved:**

- Source code (`services/`, `shared/`, `tests/`)
- Configuration files (`*.json`, `*.yml`)
- Requirements files (`requirements.txt`)
- Git repository (`.git/`)

### `test-clean-build.sh` - Validate Complete Build

Validates that all Docker builds work correctly from a clean state.

**Usage:**

```bash
# Full validation (recommended before committing)
./scripts/test-clean-build.sh

# Quick mode - skip individual service builds
./scripts/test-clean-build.sh --quick
```

**What this script does:**

1. Cleans all build artifacts (calls `clean-all.sh`)
2. Validates Docker build context
3. Builds all individual service Docker images
4. Tests Docker Compose build
5. Verifies all images were created

**When to use:**

- Before committing changes to Dockerfiles
- After modifying requirements.txt files
- When changing `shared/` module code
- When troubleshooting build issues reported by other developers

## Available Scripts

### Development Environment

#### `start-all-dev.sh`

Starts the development environment with live code changes and debugging features.

**Features:**

- Docker Compose based development environment
- Source bind mounts into service containers
- Volume mounts for live code changes (no rebuild needed)
- Debug logging and ports
- FastAPI auto-reload
- Direct database access
- Single worker for easier debugging

**Usage:**

```bash
pnpm server:dev:all                       # Start development environment
pnpm --dir apps/server run dev:all -- --follow-logs  # Start and follow logs
pnpm --dir apps/server run dev:all -- --build    # Force rebuild containers
pnpm --dir apps/server run dev:all -- --help     # Show help
```

#### `stop-all-dev.sh`

Stops the development environment with optional cleanup options.

**Features:**

- Safe shutdown with data preservation
- Optional volume and image cleanup
- Confirmation prompts for destructive operations
- Detailed status reporting

**Usage:**

```bash
pnpm server:dev:all:stop                  # Stop development environment
pnpm --dir apps/server run dev:all:stop -- --cleanup  # Stop with full cleanup
pnpm --dir apps/server run dev:all:stop -- --remove-volumes # Stop and remove data volumes
pnpm --dir apps/server run dev:all:stop -- --force    # Stop without confirmations
pnpm --dir apps/server run dev:all:stop -- --help     # Show help
```

### Production Environment

#### `start-all-prod.sh`

Starts the production environment with security hardening and performance optimizations.

**Features:**

- Security hardening (non-root users, read-only filesystems)
- Resource limits and monitoring
- Multiple worker replicas
- Environment variable validation
- Production safety checks

**Usage:**

```bash
./scripts/start-all-prod.sh               # Start production environment
./scripts/start-all-prod.sh --scale 5     # Start with 5 health check workers
./scripts/start-all-prod.sh --check-env   # Check environment variables first
./scripts/start-all-prod.sh --help        # Show help
```

**Environment Variables:**

- `INFLUXDB_TOKEN` - InfluxDB authentication token
- `INFLUXDB_ADMIN_USER` - InfluxDB admin username
- `INFLUXDB_ADMIN_PASSWORD` - InfluxDB admin password
- `REDIS_DATA_PATH` - Custom Redis data path
- `INFLUXDB_DATA_PATH` - Custom InfluxDB data path

#### `stop-all-prod.sh`

Stops the production environment with safety checks and backup reminders.

**Features:**

- Production safety confirmations
- Backup verification prompts
- Graceful shutdown options
- Data preservation by default
- Maintenance reminders

**Usage:**

```bash
./scripts/stop-all-prod.sh                # Stop production environment
./scripts/stop-all-prod.sh --graceful     # Graceful shutdown with timeout
./scripts/stop-all-prod.sh --backup-check # Check backup status first
./scripts/stop-all-prod.sh --status       # Show detailed status before stopping
./scripts/stop-all-prod.sh --force        # Stop without confirmations (use with caution)
./scripts/stop-all-prod.sh --help         # Show help
```

## Quick Start

### Development Workflow

```bash
# Start development environment
pnpm --dir apps/server run dev:all -- --follow-logs

# Make code changes (they'll be reflected immediately)
# ... edit files in services/ or shared/ directories ...

# Stop when done
pnpm --dir apps/server run dev:all:stop
```

### Production Deployment

```bash
# Start production environment
./scripts/start-all-prod.sh --check-env

# Monitor the system
docker stats
docker compose -f docker-compose.yml -f docker-compose.prod.yml logs -f

# Stop for maintenance
./scripts/stop-all-prod.sh --backup-check --graceful
```

## Script Features

### Development Scripts

- **Live Code Changes**: No container rebuilds needed for code changes
- **Debug Support**: Debug ports and verbose logging
- **Fast Iteration**: Quick startup and shutdown cycles
- **Cleanup Options**: Various levels of cleanup for testing

### Production Scripts

- **Security Focus**: Production-grade security configurations
- **Resource Management**: CPU and memory limits with monitoring
- **High Availability**: Multiple replicas and restart policies
- **Backup Integration**: Backup verification and reminders
- **Graceful Operations**: Proper shutdown sequences

## Troubleshooting

### Common Issues

1. **Permission Denied**

   ```bash
   chmod +x scripts/*.sh
   ```

2. **Docker Not Running**
   - Start Docker Desktop or Docker daemon
   - Scripts will check and provide clear error messages

3. **Port Conflicts**
   - Scripts will detect and report port conflicts
   - Use `lsof -i :PORT` to identify conflicting processes

4. **Volume Permission Issues**
   ```bash
   sudo chown -R $USER:$USER ./redis_data ./influxdb_data
   ```

### Getting Help

Each script includes comprehensive help documentation:

```bash
pnpm --dir apps/server run dev:all -- --help
./scripts/start-all-prod.sh --help
pnpm --dir apps/server run dev:all:stop -- --help
./scripts/stop-all-prod.sh --help
```

## Integration with Docker Compose

These scripts are wrappers around Docker Compose commands and can be used alongside direct Docker Compose commands:

```bash
# Using pnpm scripts from the monorepo root (recommended)
pnpm server:dev:all

# Using Docker Compose directly for the same server dev stack
cd apps/server
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build

# Both approaches are compatible and can be mixed as needed
```
