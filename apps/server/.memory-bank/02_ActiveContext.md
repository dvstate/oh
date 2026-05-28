# Active Context

## Current Work Focus

### Health Check Inspector Page (April 2026)

Added a new web-based Health Check Inspector page at `/dashboard/health-checks` for diagnosing health check execution status. Accessible by clicking the HC badge on the main dashboard.

**Features:**

- Summary bar with total missions, health checks, scored/not-scored counts
- Per-mission table listing every health check definition with:
  - Color-coded status badge (HEALTHY/DEGRADED/WARNING/CRITICAL/UNKNOWN/NOT SCORED)
  - Last scored timestamp (confirms worker is executing checks)
  - Sensor data timestamp
  - Sensor dependencies (which sensor.field combinations the check evaluates)
  - Rule count
- Expandable detail panel for each health check showing:
  - Description, evaluation strategy, default status, staleness threshold
  - Detailed rule evaluation results with actual sensor values vs expected
  - Condition-level pass/fail breakdown
- "Not Scored" diagnostic: shows which sensors need to be published
- Status filter dropdown
- Auto-refresh toggle (5s polling)
- HC badge on main dashboard is now a clickable link to the inspector

**Files Added:**

- `services/odyssey-server/app/api/dashboard/static/health-checks.html` — Inspector HTML page
- `services/odyssey-server/app/api/dashboard/static/health-checks.js` — Inspector JS

**Files Changed:**

- `services/odyssey-server/app/api/dashboard/service.py` — Added `get_health_checks_inspection_data()` method
- `services/odyssey-server/app/api/dashboard/router.py` — Added health check inspector page route and data API endpoint
- `services/odyssey-server/app/api/dashboard/static/dashboard.js` — HC badge is now a clickable link

### Dashboard Mission Health Check Count Bug Fix (April 2026)

**Bug Found & Fixed:** The dashboard's Active Missions section showed "0 HC" for all activated missions, even when the mission JSON contained many health check definitions.

**Two Bugs Found:**

1. **Wrong Redis Key Prefix:** `_get_active_missions()` in `DashboardService` scanned for `health_check_result:{manager_id}:{user_id}:*` but the `HealthCheckCacheService` stores results under `health_check:{manager_id}:{user_id}:{mission_id}:{health_check_id}`. The prefixes never matched, so the count was always 0.

2. **Counting Results Instead of Definitions:** Even with the correct prefix, these Redis keys only exist after the health check worker computes results from sensor data. Before any data flows in, the count would still be 0 despite having health checks defined in the mission.

**Fix:** Changed `_get_active_missions()` to read health check and alert definition counts directly from the stored mission data (which is already loaded from Redis in the same method), and also scan for computed result keys with the correct `health_check:` prefix.

**Dashboard now shows:**

- Health check definition count from mission data (e.g., "12 HC")
- Health check results scored so far, if any (e.g., "12 HC (8 scored)")
- Alert rule definition count or active alert count
- Mission name instead of just mission ID
- Tooltip with detailed counts on hover

**Files Changed:**

- `services/odyssey-server/app/api/dashboard/service.py` — Fixed `_get_active_missions()` to count definitions from mission data + use correct key prefix for results
- `services/odyssey-server/app/api/dashboard/static/dashboard.js` — Updated `updateMissions()` to display richer mission info

### Queue Drain Bug Fix & Queue Inspector (April 2026)

**Bug Found & Fixed:** The health-check-worker's `processing_loop()` had a critical bug where, when no active missions were present, the worker would skip pulling data from the Redis queue entirely (`continue` before `get_sensor_data_batch()`). This meant the `sensor_data_queue` grew unbounded whenever publishers were sending data but no missions were activated. Queue depth was observed at 4,700+ and climbing.

**Fix:** Moved `get_sensor_data_batch()` before the active missions check. The worker now **always** drains the queue. When there are no active missions, data is consumed but not processed (health checks/alerts are skipped). This prevents unbounded queue growth.

**Queue Inspector Page:** Added a new web-based queue inspection page at `/dashboard/queue` for diagnosing queue issues:

- **API Endpoints:**
  - `GET /dashboard/queue/data?offset=0&count=50` — Peek at queue items without removing them (paginated, newest-first)
  - `POST /dashboard/queue/clear` — Clear the entire queue (destructive)
- **Frontend:** Full HTML page with:
  - Queue depth, oldest item info, page position stats
  - Paginated table showing SensorId, Time, Tags, Fields for each queued item
  - Auto-refresh toggle (5s polling)
  - Clear Queue button with confirmation modal
- **Dashboard Link:** Queue Depth card on main dashboard (`/`) is now a clickable link to `/dashboard/queue` with "View Queue →" subtitle

**Files Changed:**

- `services/health-check-worker/worker.py` — Fixed processing_loop to always drain queue
- `shared/services/sensor_queue_service.py` — Added `peek_queue_items()` method
- `services/odyssey-server/app/api/dashboard/service.py` — Added `get_queue_inspection_data()` and `clear_queue()` methods
- `services/odyssey-server/app/api/dashboard/router.py` — Added queue page route and API endpoints
- `services/odyssey-server/app/api/dashboard/static/queue.html` — New queue inspection page
- `services/odyssey-server/app/api/dashboard/static/queue.js` — New queue page JS
- `services/odyssey-server/app/api/dashboard/static/index.html` — Queue Depth card now clickable

### Status Dashboard (April 2026)

Added a web-based status dashboard served directly by the Odyssey Server at the root URL (`/`). Provides a quick-glance view of server health and activity for developers.

**Dashboard Sections:**

- **Server Identity**: Server ID, version, uptime, platform
- **Stack Health**: Overall health from system-health-monitor (Redis, InfluxDB, Odyssey Server checks)
- **Resource Usage**: Memory (RSS), CPU %, threads, open files
- **Pipeline Metrics**: Requests/60s, avg processing time, avg network latency, queue depth, WS subscribers, active alerts
- **Active Missions**: List with health check and alert counts per mission
- **Alert Summary**: Counts by severity (Emergency, Critical, Warning, Info)
- **Recent Sensor Activity**: Table of recently seen sensors with publisher ID, count, last seen
- **Configuration Overview**: Security settings, devtools, log buffer, config file status
- **Log Buffer Summary**: Bar chart of log levels with counts

**Implementation:**

- New module: `app/api/dashboard/` with `router.py`, `service.py`, and `static/` directory
- `DashboardService` aggregates data from existing services (system health, performance tracker, Redis, WebSocket manager, log buffer)
- `SensorActivityTracker` - lightweight in-memory OrderedDict tracking recent sensor activity (max 500 sensors)
- Sensor tracker hooked into `SensorService.process_sensor_data()` for zero-overhead tracking
- HTML served at `GET /` with Tailwind CSS (CDN), JS polls `GET /dashboard/status` and `GET /dashboard/sensors` every 5 seconds
- Quick links to `/docs`, `/redoc`, `/openapi.json` in header and footer
- No authentication required (devtools-level feature)
- No Docker changes needed — served by existing odyssey-server container

**API Endpoints:**

- `GET /` — Dashboard HTML page
- `GET /dashboard/status` — Aggregated status JSON
- `GET /dashboard/sensors` — Recent sensor activity

### Docker Network Fix and Compose Cleanup (April 2026)

Fixed a critical issue where containers were split across two different Docker networks, breaking all inter-service communication.

**Root Cause:** The override compose files (`docker-compose.dev.yml`, `docker-compose.devcontainer.yml`, `docker-compose.prod.yml`) each defined their own network names (e.g., `odyssey-health-dev-network`, `odyssey-health-prod-network`) that differed from the base file's `odyssey-health-network`. When multiple `docker compose up` invocations happened without clean teardowns, some containers ended up on one network while infrastructure services (redis, influxdb) were on another, making DNS resolution impossible between them.

**Changes Made:**

- Removed `networks:` override blocks from `docker-compose.dev.yml`, `docker-compose.devcontainer.yml`, and `docker-compose.prod.yml`
- All environments now inherit the single `odyssey-health-network` from the base `docker-compose.yml`
- This is safe because dev and production stacks are never run simultaneously

**Bug Fix:** Also discovered and fixed a pre-existing bug where `influx-publisher` was missing `REDIS_URL=redis://redis:6379` in the base, dev, and prod compose files. The publisher was falling back to `localhost:6379`, which doesn't work in a container. (The devcontainer override already had it.)

**Key Lesson:** Always use the `start-all-dev.sh` / `stop-all-dev.sh` scripts to manage services. Manual `docker compose` commands with inconsistent file arguments caused this split-network mess.

### Publisher Simulator Separated from Compose Stack (April 2026)

Removed the publisher-simulator from all docker-compose files and made it a fully standalone Docker container. Previously it was defined in `docker-compose.yml` with a `profiles: [tools, dev]` flag and `depends_on: odyssey-server`. Running `./start.sh` would invoke `docker compose --profile tools up publisher-simulator`, which resolved the full dependency chain and could recreate redis, influxdb, and odyssey-server if the compose config didn't match the running stack.

**Changes:**

- Removed `publisher-simulator` service from `docker-compose.yml` and `docker-compose.devcontainer.yml`
- Rewrote `tools/publisher-simulator/start.sh` to use plain `docker build` + `docker run` with `--network odyssey-health-network`
- Rewrote `tools/publisher-simulator/stop.sh` to use plain `docker stop` + `docker rm`
- Start script includes pre-flight checks (network exists, odyssey-server is running)
- Updated `tools/publisher-simulator/README.md`

**Result:** Starting/stopping the simulator never touches the main stack. Zero interference.

### Devcontainer Migration to Docker-Outside-of-Docker (April 2026)

Migrated the devcontainer from a custom Dockerfile with manual Docker CLI installation to the standard `docker-outside-of-docker` devcontainer feature, consistent with the odyssey-health-manager project.

**Key Changes:**

- Replaced custom `.devcontainer/Dockerfile` with feature-based configuration
- Uses `ghcr.io/devcontainers/features/docker-outside-of-docker:1` instead of manual Docker CLI install
- Added `ghcr.io/devcontainers/features/node:1` and `ghcr.io/devcontainers/features/git:1` features
- Deleted `.devcontainer/Dockerfile` entirely
- Added `postStartCommand` for docker.sock permissions
- Added port labels for better VS Code UX

**Scripts Updated:**

- All scripts now use `docker compose` (modern syntax) instead of deprecated `docker-compose` (hyphenated)
- Availability check changed from `command -v docker-compose` to `docker compose version`
- Updated: `stop-all-dev.sh`, `start-all-prod.sh`, `stop-all-prod.sh`, `test-clean-build.sh`, `scripts/README.md`
- `start-all-dev.sh` already used the modern syntax

**Architecture Decision:**

- The migration plan from the manager project recommended `--network container:$DEVCONTAINER_ID` for Redis, but this does NOT apply here
- This project uses docker-compose to orchestrate ALL services (Redis, InfluxDB, etc.) on a compose network
- Services find each other by service name (e.g., `redis://redis:6379`), not localhost
- No changes needed to docker-compose files or service networking

### Data Management API (Completed April 2026)

Implemented a comprehensive Data Management API for InfluxDB operations, allowing remote users (health manager instances) to monitor, manage, and archive database data.

**Key Features:**

- **InfluxDB Status**: Query connection status, data summary (oldest/newest records, record count, measurements), and retention policy
- **Measurement Details**: List all measurements with stats (record count, time range, field/tag keys)
- **Archive System**: Background task-based archiving with progress tracking
  - Create archives (gzip or zip compression)
  - Track task status with progress percentage
  - List/download/delete completed archives
  - Cancel in-progress tasks
- **Database Reset**: Two-step confirmation process (request token → confirm with phrase "DELETE ALL DATA")

**Implementation:**

- New router: `/data-management` with 12 endpoints
- Services: `InfluxDBService` for database operations, `ArchiveService` for archive/task management
- Background tasks with Redis state persistence
- Manager JWT authentication on all endpoints

### Health Check Schema Cleanup (Completed April 2026)

Successfully removed all v1/v2 versioning from the health check system. The codebase now uses a single, unified health check schema based on what was previously called "v2". All references to "v1" and "v2" have been removed from filenames, class names, variable names, and comments.

**Key Changes:**

- `HealthCheckEngineV2` → `HealthCheckEngine` in `shared/services/health_check_engine.py`
- Removed all v1 health check models and evaluation code
- Unified API endpoints (removed `/v2` prefix)
- Simplified cache service to single set of methods
- Updated worker to use single engine

### Alert System (Completed April 2026)

The alert system is fully implemented with mission-scoped alert processing:

- **AlertEngine**: Evaluates alert rules against sensor data
- **AlertStateService**: Manages state transitions (INACTIVE → PENDING_ACTIVATION → ACTIVE → PENDING_DEACTIVATION)
- **AlertCacheService**: Redis-based storage for active alerts and acknowledgments

## Recent Changes

### April 2026 - Test Suite Fixes and Operator Enum Clarification

Fixed test suite import errors and clarified the purpose of two separate operator enums:

**Operator Enums (Intentionally Separate):**

- `ConditionOperator`: For health check rules - pure value comparisons
  - EqualTo, NotEqualTo, LessThan, GreaterThan, LessThanOrEqual, GreaterThanOrEqual
- `AlertRuleOperator`: For alert trigger criteria - requires access to sensor_data
  - LessThan, GreaterThan, EqualTo, NotEqualTo, AgeOlderThan
  - Note: AGE_OLDER_THAN compares sensor_data.Time to current time (not a field value)

**Test Fixes:**

- Fixed all alert tests to import `AlertRuleOperator` instead of non-existent `RuleOperator`
- Rewrote `test_jwt_auth.py` to test current JWT models (`PublisherJWTPayload`, `ManagerJWTPayload`)
- 94 tests passing

### April 2026 - Health Check V2 Cleanup

- Removed all v1/v2 distinctions from health check system
- Unified to single health check schema
- Simplified codebase by removing backward compatibility code
- Updated all imports and exports

### April 2026 - Alert System Implementation

- Created full alert system with state machine for activation/deactivation delays
- Added mission-scoped alert processing
- Implemented alert acknowledgment API

## Project Architecture

### Health Check Flow

```
Sensor Data → Redis Queue → Health Check Worker → Health Check Engine → Redis Cache → API
```

### Alert Flow

```
Sensor Data → Alert Engine → Alert State Service → Alert Cache → WebSocket/API
```

## Key Design Decisions

1. **Single Schema**: Health checks use unified schema with:
   - HealthStatus enum: HEALTHY, DEGRADED, WARNING, CRITICAL, UNKNOWN
   - Rules-based evaluation with AND/OR condition logic
   - WORST or FIRST_MATCH rule evaluation strategies

2. **Mission Scoping**: All data is scoped to manager:user:mission

3. **Redis Caching**: Health check results and alerts stored in Redis for fast retrieval

## API Endpoints

### Health Checks

- `GET /health-checks` - All health checks grouped by mission
- `GET /health-checks/mission/{manager_id}/{user_id}` - Health checks for active mission

### Alerts

- `GET /alerts/{manager_id}/{user_id}` - Active alerts for mission
- `POST /alerts/{manager_id}/{user_id}/{alert_id}/acknowledge` - Acknowledge alert

## Configuration

Health check staleness threshold: 30 seconds (configurable per health check)

## Next Steps

1. Frontend integration testing with new health check schema
2. Monitor alert system performance in production
3. Consider adding health check result history (InfluxDB logging)

### Publisher Package Extraction (April 2026)

Extracted `shared/publishers/` into a standalone pip-installable Python package at `~/repos/hii/odyssey-health-publisher/`. The package is fully self-contained with zero dependency on the odyssey-health-server `shared/` directory.

**Package:** `odyssey-health-publisher` (import as `odyssey_publisher`)

**Why:** The Publisher class needs to be used by external programs. Copy-pasting the file is not maintainable. A pip-installable package from a separate Git repo is the standard Python solution.

**Structure:**

```
odyssey-health-publisher/
├── pyproject.toml
├── README.md
├── .gitignore
└── src/odyssey_publisher/
    ├── __init__.py      # Public API exports
    ├── publisher.py     # Main Publisher class + generate_key_pair
    ├── models.py        # SensorData + PublishResult (bundled)
    ├── exceptions.py    # Publisher-specific exceptions
    ├── _utils.py        # utc_now + setup_logging (bundled)
    └── py.typed         # PEP 561 marker
```

**Bundled dependencies** (inlined from shared/ to avoid coupling):

- `SensorData` model from `shared/models.py`
- `utc_now()` from `shared/utils/datetime_utils.py`
- `setup_logging()` from `shared/utils/logging_utils.py`

**To complete setup:**

1. Create blank GitLab project at `uxs-dev-group/odyssey/Health/odyssey-health-publisher`
2. From the package directory:
   ```bash
   git remote add origin git@ccoe-gitlab.hii-tsd.com:uxs-dev-group/odyssey/Health/odyssey-health-publisher.git
   git push -u origin main
   ```
3. External projects install with:
   ```bash
   pip install "odyssey-health-publisher @ git+ssh://git@ccoe-gitlab.hii-tsd.com/uxs-dev-group/odyssey/Health/odyssey-health-publisher.git"
   ```

**Note:** The `shared/publishers/` directory in odyssey-health-server still exists and continues to be used by internal services (publisher-simulator, etc.). The external package is a parallel distribution channel.
