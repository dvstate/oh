# Progress

## What Works

### Core Infrastructure

- ✅ FastAPI server with async support
- ✅ Redis connection management
- ✅ InfluxDB integration for time-series data
- ✅ WebSocket support for real-time updates
- ✅ JWT authentication for publishers and managers
- ✅ Docker containerization with compose files
- ✅ Devcontainer with docker-outside-of-docker (consistent with manager project)
- ✅ All scripts use modern `docker compose` syntax

### Health Check System

- ✅ Health check schema with rules-based evaluation
- ✅ HealthStatus enum: HEALTHY, DEGRADED, WARNING, CRITICAL, UNKNOWN
- ✅ Condition operators: EqualTo, NotEqualTo, LessThan, GreaterThan, LessThanOrEqual, GreaterThanOrEqual
- ✅ AND/OR condition logic within rules
- ✅ WORST and FIRST_MATCH rule evaluation strategies
- ✅ Staleness detection (configurable per health check)
- ✅ Missing data detection (returns UNKNOWN)
- ✅ Health check caching in Redis
- ✅ Health check worker processing sensor data

### Alert System

- ✅ Alert rules with trigger criteria
- ✅ Multiple severity levels: Info, Warning, Critical, Emergency
- ✅ State machine for alert lifecycle (activation/deactivation delays, cooldown)
- ✅ Alert acknowledgment API
- ✅ Mission-scoped alert processing

### Active Mission System

- ✅ Mission activation/deactivation API
- ✅ Dynamic health check loading from missions
- ✅ Mission discovery by workers
- ✅ Health check results scoped to manager:user:mission

### API Endpoints

- ✅ `GET /health-checks` - All health checks grouped by mission
- ✅ `GET /health-checks/mission/{manager_id}/{user_id}` - Health checks for active mission
- ✅ `POST /active-mission/{manager_id}/{user_id}` - Activate mission
- ✅ `DELETE /active-mission/{manager_id}/{user_id}` - Deactivate mission
- ✅ `GET /alerts/{manager_id}/{user_id}` - Active alerts
- ✅ `POST /alerts/{manager_id}/{user_id}/{alert_id}/acknowledge` - Acknowledge alert

### Status Dashboard

- ✅ `GET /` - Dashboard HTML page (root URL)
- ✅ `GET /dashboard/status` - Aggregated system status JSON
- ✅ `GET /dashboard/sensors` - Recent sensor activity
- ✅ `GET /dashboard/queue` - Queue inspection HTML page
- ✅ `GET /dashboard/queue/data` - Queue contents API (paginated peek)
- ✅ `POST /dashboard/queue/clear` - Clear queue API
- ✅ `SensorActivityTracker` - In-memory sensor activity tracking
- ✅ `DashboardService` - Aggregated data from all services
- ✅ Queue Depth card links to queue inspector page
- ✅ `GET /dashboard/health-checks` - Health check inspector HTML page
- ✅ `GET /dashboard/health-checks/data` - Health check inspection data API (definitions merged with results)
- ✅ HC badge on main dashboard links to health check inspector
- ✅ Links to `/docs`, `/redoc`, `/openapi.json`

### Data Management API

- ✅ `GET /data-management/influxdb/status` - InfluxDB status and data summary
- ✅ `GET /data-management/influxdb/measurements` - List measurements with stats
- ✅ `POST /data-management/archives` - Create archive task
- ✅ `GET /data-management/archives/tasks` - List archive tasks
- ✅ `GET /data-management/archives/tasks/{task_id}` - Get task status
- ✅ `POST /data-management/archives/tasks/{task_id}/cancel` - Cancel task
- ✅ `GET /data-management/archives` - List completed archives
- ✅ `GET /data-management/archives/{archive_id}` - Get archive details
- ✅ `GET /data-management/archives/{archive_id}/download` - Download archive
- ✅ `DELETE /data-management/archives/{archive_id}` - Delete archive
- ✅ `POST /data-management/influxdb/reset/request` - Request reset token
- ✅ `POST /data-management/influxdb/reset/confirm` - Confirm database reset

## What's Left to Build

### Potential Enhancements

- [ ] Health check result history logging to InfluxDB
- [ ] WebSocket broadcast for health check status changes
- [ ] Alert history query API
- [ ] Performance optimizations for high-volume sensor data

## Current Status

**Status: Stable**

The health check system is fully functional with the unified schema (v1/v2 versioning removed). The alert system is complete with mission-scoped processing.

## Known Issues

None currently.

### Recently Resolved

- **Dashboard "0 HC" Bug (April 2026)**: Dashboard showed "0 HC" for all activated missions due to two bugs: (1) wrong Redis key prefix — scanned for `health_check_result:*` but cache uses `health_check:*`, and (2) counted computed results instead of mission health check definitions. Fixed by reading definition counts from stored mission data and using correct key prefix for result counts.
- **Queue Drain Bug (April 2026)**: Health-check-worker's `processing_loop()` skipped `get_sensor_data_batch()` when no active missions were present, causing `sensor_data_queue` to grow unbounded. Fixed by always draining the queue; data is consumed but not processed when no missions are active.
- **Split Docker Networks (April 2026)**: Override compose files defined separate network names (`odyssey-health-dev-network`, `odyssey-health-prod-network`) causing containers to land on different networks when compose commands were run inconsistently. Fixed by removing all network overrides — all environments now inherit `odyssey-health-network` from the base file.
- **Influx Publisher Missing REDIS_URL (April 2026)**: `influx-publisher` was missing `REDIS_URL` environment variable in base, dev, and prod compose files, causing it to default to `localhost:6379` which fails in a container. Added `REDIS_URL=redis://redis:6379` to all compose files.

## Evolution of Project Decisions

### April 2026 - Health Check Schema Unification

**Decision**: Remove v1/v2 versioning and unify to single schema

**Rationale**:

- The v2 schema was significantly different from v1
- Maintaining backward compatibility added unnecessary complexity
- Having `health_check_engine_v2.py` without a `health_check_engine_v1.py` was confusing
- Manager project already migrated to new schema

**Changes Made**:

1. Renamed `HealthCheckEngineV2` → `HealthCheckEngine`
2. Renamed `health_check_engine_v2.py` → `health_check_engine.py`
3. Removed all v1 health check models
4. Removed `/v2` prefix from API endpoints
5. Unified cache service methods
6. Updated worker to use single engine

**Impact**: All health check definitions must use the new schema format with rules/conditions structure.

### Earlier Decisions

- **Mission Scoping**: All data scoped by manager:user:mission for multi-tenant support
- **Redis Caching**: Health check results cached in Redis for fast API responses
- **Worker Architecture**: Separate worker process for health check evaluation allows scaling

## Test Coverage

**Total: 197 tests (185 unit tests, 12 integration tests)**

### Running Tests

| Command                        | Tests Run            | Requirements |
| ------------------------------ | -------------------- | ------------ |
| `pytest tests/`                | 185 unit tests       | None         |
| `pytest tests/ -m ""`          | All 197 tests        | Redis        |
| `pytest tests/ -m integration` | 12 integration tests | Redis        |

### Data Management API Tests (54 tests)

- `tests/data_management/test_models.py` - Pydantic model validation (21 tests)
- `tests/data_management/test_archive_service.py` - Archive task management (17 tests)
- `tests/data_management/test_influxdb_service.py` - InfluxDB service operations (14 tests)

### Alert System Tests (92 tests)

- `tests/alerts/test_alert_cache_service.py` - Alert caching (34 tests)
- `tests/alerts/test_alert_engine.py` - Alert rule evaluation (29 tests)
- `tests/alerts/test_alert_state_service.py` - State machine (17 tests)
- `tests/alerts/test_alert_integration.py` - Integration tests (12 tests, marked `@pytest.mark.integration`)

### JWT Authentication Tests (14 tests)

- `tests/test_jwt_auth.py` - JWT payload models and validation

### Notes

- Integration tests are marked with `@pytest.mark.integration` and excluded by default in `pytest.ini`
- Unit tests run fast (~1 second) without external dependencies
- To run ALL tests including integration: `docker compose up redis -d && pytest tests/ -m ""`
- See `docs/development/testing.md` for complete testing documentation

## File Structure (Key Components)

```
shared/
├── models.py                    # All data models including HealthCheck, HealthCheckResult
├── services/
│   ├── __init__.py              # Service exports
│   ├── health_check_engine.py   # Health check evaluation engine
│   ├── health_check_cache_service.py  # Redis caching for results
│   ├── mission_discovery_service.py   # Active mission discovery
│   ├── alert_engine.py          # Alert evaluation
│   ├── alert_cache_service.py   # Alert caching
│   └── alert_state_service.py   # Alert state machine

services/
├── health-check-worker/
│   └── worker.py                # Main worker processing sensor data
└── odyssey-server/
    └── app/api/health_checks/
        ├── router.py            # API endpoints
        └── service.py           # API service layer
```
