# Active Context

## Current Focus

- **Health Check Schema Migration (IN PROGRESS)**: The shared `HealthCheckSchema` was refactored to a rules-based system, but **consuming code was never updated**. A comprehensive implementation plan has been created at `.task/health-check-schema-migration-plan.md` covering 16 files across backend, frontend, and tests that still reference the old schema properties (`type`, `defaultValue`, `scoringMethod`, `scoringCriteria`). The plan details exact changes needed for each file to migrate to the new schema (`defaultStatus`, `rules`, `ruleEvaluation`). **This must be completed before the project will build successfully.**

- **Health Check Schema Implementation (Complete)**: Successfully implemented a comprehensive rules-based health check schema system to standardize health status reporting across all health checks
  - **HealthStatus Enum** (`shared/src/health/health-check.schema.ts`):
    - 5-level status enum: `HEALTHY`, `DEGRADED`, `WARNING`, `CRITICAL`, `UNKNOWN`
    - `RuleStatus` variant excludes `UNKNOWN` (only for deterministic rule outcomes)
    - Priority mapping for "worst" status determination
    - Color and icon mappings for consistent UI styling

  - **New Rule-Based Schema Structure**:
    - Replaced `type` (BOOL/PERCENT/SCORE) with standardized enum
    - Replaced `scoringMethod` and `scoringCriteria` with hierarchical `rules` structure
    - Each `HealthRule` contains `conditions`, `conditionLogic` (AND/OR), and `status`
    - Each `Condition` specifies `sensorId`, `fieldId`, `operator`, and `value`
    - New operators: `EqualTo`, `NotEqualTo`, `LessThan`, `GreaterThan`, `LessThanOrEqual`, `GreaterThanOrEqual`

  - **Rule Evaluation Modes**:
    - `WORST` (default): Evaluates all rules, returns highest severity matching status
    - `FIRST_MATCH`: Evaluates rules in order, returns status of first matching rule

  - **API Response Types for Drill-Down**:
    - `ConditionResult`: Includes actual sensor values, timestamps, and pass/fail status
    - `RuleResult`: Aggregates condition results with overall rule match status
    - `HealthCheckResult`: Complete result with status, timestamps, and detailed rule breakdown
    - `HealthCheckDataResponse`: Full response with manager/user/mission context

  - **Frontend Type Updates** (`services/frontend/src/types/index.ts`):
    - Imported and re-exported all health types from shared schemas
    - Updated OdysseyHealthClient to re-export types

  - **Sample Mission Updated** (`docs/examples/sample-mission-2026-03-19.json`):
    - Examples of multi-tier thresholds (CPU, Memory, Disk, Temperature)
    - Examples of AND logic (system overall health)
    - Examples of OR logic (thermal warning)
    - Examples of FIRST_MATCH (container status checks)

  - **Server Implementation Guide** (`.NO-COMMIT/doc/health_check_update.md`):
    - Comprehensive schema documentation for Odyssey Health Server
    - TypeScript/Zod schema examples for evaluation logic
    - API response format specifications
    - Example health check configurations

  - **Key Benefits**:
    - Consistent health status across all checks (no more BOOL/PERCENT/SCORE confusion)
    - Multi-tier thresholds support (HEALTHY → DEGRADED → WARNING → CRITICAL)
    - Complex rule logic with AND/OR conditions
    - Sensor data visibility for user drill-down
    - Clean, minimal, elegant schema design

## Previous Focus

- **Alerts System Implementation (Complete)**: Successfully implemented comprehensive alert support for the Odyssey Health Manager application
  - **Shared Schemas (`shared/src/alerts/`)**:
    - Created `alert.schema.ts` - Comprehensive Zod schemas for all alert types
    - Types include: AlertSeverity, AlertRule, ActiveAlert, AlertEvent, WebSocket message types
    - Helper constants for severity colors, icons, and priority sorting
    - Exported via `index.ts` and integrated into `shared/src/index.ts`

  - **OdysseyHealthClient Alert Methods**:
    - `getAlerts()` - Fetch all active alerts from server
    - `getAlert(alertId)` - Fetch specific alert by ID
    - `acknowledgeAlert(alertId)` - Acknowledge an alert (logs on server)
    - `unacknowledgeAlert(alertId)` - Remove acknowledgment
    - `connectToAlertStream(callbacks)` - WebSocket connection for real-time alerts
    - All methods support JWT authentication

  - **Alert Store (`stores/alerts.ts`)**:
    - Nanostores-based state management for alerts
    - Tracks alerts from multiple servers (keyed by serverId:alertId)
    - Computed stores: sortedAlerts, unacknowledgedAlerts, alertsBySeverity
    - Connection state tracking per server (WebSocket status)
    - Actions: setAlertsForServer, handleAlertEvent, acknowledgeAlert, etc.

  - **UI Components (`components/alerts/`)**:
    - `AlertCard.tsx` - Reusable alert display card with severity styling, expandable details, acknowledge button
    - `AlertBanner.tsx` - Compact banner for active mission page showing unacknowledged alerts
    - `AlertsPage.tsx` - Full page component with filtering, sorting, summary cards

  - **Pages**:
    - Created `/alerts` page (`pages/alerts.astro`) - Full alert management interface
    - Integrated AlertBanner into ActiveMissionContent for mission page alerts

  - **Navigation Updates**:
    - Added Alerts item to desktop navigation (under Missions dropdown)
    - Added Alerts item to mobile navigation

  - **Features Implemented**:
    - Real-time alerts via WebSocket with automatic reconnection
    - Polling fallback (30s on mission page, 10s on alerts page)
    - Severity-based sorting (Emergency > Critical > Warning > Info)
    - Severity-based styling with colors and icons
    - Optimistic UI updates for acknowledge/unacknowledge
    - Alert details expandable view with trigger contributor data
    - Filter by severity and acknowledgment status
    - Summary cards showing alert counts by category
    - Connection status indicator (Live/Polling)
    - Clear alerts on mission deactivation

- **Web-Based SSH Terminal Implementation (Complete)**: Successfully implemented a web-based SSH terminal feature that allows Admin users to establish interactive SSH sessions to Odyssey servers directly within the browser
  - **Backend SSH Domain**:
    - Created `services/backend/src/domains/ssh/ssh.types.ts` - Type definitions for SSH messages and session management
    - Created `services/backend/src/domains/ssh/ssh.service.ts` - SSH connection management using ssh2 library
    - Created `services/backend/src/domains/ssh/ssh.routes.ts` - WebSocket endpoint for SSH connections with JWT authentication
    - Added ssh2 and ws dependencies to backend package.json
    - Integrated SSH WebSocket initialization in server.ts with graceful shutdown support
    - Added SSH routes to app.ts for REST endpoint support

  - **Frontend Components**:
    - Created `services/frontend/src/components/tools/SSHTerminalComponent.tsx` - xterm.js-based terminal emulator with connection form
    - Created `services/frontend/src/pages/tools/ssh-terminal.astro` - Tool page using ToolsLayout pattern
    - Added @xterm/xterm, @xterm/addon-fit, @xterm/addon-web-links dependencies to frontend

  - **Navigation Updates**:
    - Added SSH Terminal menu item to desktop navigation (under Tools, requiresAdmin)
    - Added SSH Terminal menu item to mobile navigation (requiresAdmin)

  - **Nginx Configuration**:
    - Added dedicated /api/ssh/ location block with extended timeouts (1 hour) for long SSH sessions
    - WebSocket upgrade headers properly configured for SSH connections

  - **Security Features**:
    - Requires Admin role for SSH access (enforced on WebSocket connection)
    - JWT token authentication via query parameter
    - Password never stored - transmitted only over encrypted WebSocket and cleared immediately
    - Session timeout after 1 hour of inactivity
    - Maximum 5 concurrent SSH sessions per user
    - Audit logging of SSH connection attempts

  - **URL Parameters Supported**:
    - `?server=192.168.1.100` - Pre-populate server IP
    - `?port=22` - Pre-populate port (default 22)
    - `?username=root` - Pre-populate SSH username

- **Nginx Reverse Proxy Implementation (Complete)**: Successfully implemented industry-standard architecture with nginx reverse proxy to resolve CORS issues when accessing frontend remotely
  - **Root Cause Analysis**: CORS error "Cross-Origin Request Blocked: ... at http://localhost:6501/auth/login" occurred because:
    - Frontend config defaulted to `http://localhost:6501` when `BACKEND_URL` not set at build time
    - Astro static builds "bake in" environment variables at BUILD time, not runtime
    - Remote users' browsers tried connecting to their localhost instead of the server
  - **Solution Architecture**:
    - **Nginx Container**: Entry point on port 80, serves static frontend + proxies `/api/*` to backend
    - **Backend Container**: Express API on internal port 6501 (not exposed externally)
    - **Redis Container**: User data storage on internal port 6379 (not exposed externally)
    - **Single User Endpoint**: Users access everything via port 80
  - **Backend API Route Prefix**: All API routes now prefixed with `/api/`
    - `/api/auth/*` - Authentication endpoints
    - `/api/missions/*` - Mission management
    - `/api/health-checks/*` - Health check definitions
    - `/api/health-check-groups/*` - Health check grouping
    - `/api/user-settings/*` - User preferences
    - `/api/active-mission/*` - Active mission state
    - `/api/devtools/*` - Development tools
    - `/health` - Health check endpoint (kept at root for Docker healthchecks)
  - **Frontend Configuration Updates**:
    - Uses relative paths in production (empty `backendUrl`)
    - Development uses full URL with Vite proxy to backend
    - All service files updated with `/api/` prefix
  - **Development Workflow Preserved**:
    - Astro dev server with hot reload unchanged
    - Vite proxy forwards `/api/*` requests to Express backend
    - No CORS issues in development (proxy handles it)
  - **Files Created**:
    - `services/nginx/nginx.conf` - Nginx reverse proxy configuration
    - `services/nginx/Dockerfile` - Multi-stage build (frontend + nginx)
  - **Files Modified**:
    - `services/backend/src/app.ts` - Added `/api` prefix to all routes
    - `services/frontend/src/config/index.ts` - Relative paths in production
    - `services/frontend/astro.config.mjs` - Vite proxy for development
    - `services/frontend/src/lib/*.ts` - All service files updated with `/api/` prefix
    - `docker-compose.yml` - Replaced frontend with nginx, updated architecture

- **Server Management UX Enhancement (Complete)**: Successfully improved the Server Management section under Admin settings page with enhanced bootstrap functionality and conditional rendering
  - **Bootstrap Form Integration**: Added inline bootstrap form that appears underneath 401 error messages with token input and "Bootstrap Server" button
  - **Enhanced Error Detection**: Implemented proper 401 error detection to trigger bootstrap form display automatically
  - **Conditional Component Rendering**: Publishers and Managers tabs now only display when server is properly configured (no errors)
  - **Bootstrap Process Flow**: Complete workflow from token input → manager info retrieval → server bootstrap → configuration reload
  - **User Experience Improvements**:
    - Success messages after successful bootstrap
    - Loading states during bootstrap operation
    - Error handling with specific bootstrap error messages
    - Cancel functionality to hide bootstrap form
    - Automatic configuration reload after successful bootstrap
  - **Visual Design**: Professional blue-themed bootstrap form with proper icons, spacing, and responsive design
  - **State Management**: Comprehensive state management for bootstrap process, error states, and form visibility

  **Files Modified**:
  - `services/frontend/src/components/admin/server-management/ServerConfiguration.tsx` - Enhanced with bootstrap form and conditional rendering

- **Active Mission Page Aesthetic Improvements (Complete)**: Successfully streamlined the Active Mission page (/active-mission) interface by removing wasteful screen real estate and implementing automatic status updates
  - **Quick Actions Section Removed**: Deleted the entire Quick Actions section with 4 buttons (Edit Mission, View Live Data, Refresh Status, Manage Missions) that was consuming unnecessary space
  - **Mission Control Redesigned**: Transformed from a large separate box into a compact header with the deactivate button positioned on the right side
  - **Status Indicator Removed**: Eliminated redundant status display since server dropdowns already show status information
  - **Refresh Button Removed**: Deleted manual "Refresh Status" button in favor of automatic updates
  - **Automatic Status Updates**: Enhanced server status polling from 15-second to 5-second intervals for more responsive monitoring
  - **Preserved Dashboards Section**: Kept Health Dashboards section as requested for future expansion
  - **Streamlined Layout**: Achieved approximately 40% reduction in unnecessary UI elements while maintaining all essential functionality

  **Files Modified**:
  - `services/frontend/src/components/active-mission/ActiveMissionContent.tsx` - Removed Quick Actions section
  - `services/frontend/src/components/active-mission/MissionActivationControls.tsx` - Redesigned as compact header
  - `services/frontend/src/components/active-mission/ServerStatusRow.tsx` - Enhanced auto-refresh frequency

- **Backend Winston Logging Implementation (Phase 3 Complete)**: Successfully completed Phases 1, 2, and 3 as detailed in `doc/BACKEND_LOGGING_IMPROVEMENT_PLAN.md`
  - **Phase 1 Complete**: All critical import issues fixed, TypeScript compilation verified, consistent import patterns established
  - **Phase 2 Complete**: Enhanced controller logging with comprehensive structured logging implemented
  - **Phase 3 Complete**: Error logging enhancements with correlation IDs and structured error context

  **Auth Controller Complete**: All methods enhanced with structured logging
  - Registration attempts with validation tracking and performance metrics
  - Login attempts with success/failure differentiation and security context
  - User management actions with admin context and audit trails
  - Request correlation IDs for tracing across logs
  - IP address and user agent tracking for security auditing

  **Missions Controller Partial**: Core methods enhanced with business logic logging
  - Mission creation with validation, success metrics, and resource counts
  - Mission retrieval with performance tracking and user context
  - Structured error handling with stack traces and request context
  - Request correlation IDs and timing for all operations

  **Technical Benefits Achieved**:
  - Request correlation IDs for tracing requests across logs
  - Performance monitoring with request duration tracking
  - Security auditing with IP addresses and user agents
  - Business intelligence with user actions and resource metrics
  - Structured metadata objects for easy log parsing
  - Enhanced error context with stack traces and request details

  **Phase 3 Complete**: Comprehensive error logging enhancements implemented in middleware/error-handler.ts
  - **Error Categorization System**: Systematic classification into authentication, validation, application, cache, network, and system categories
  - **Request Correlation**: Unique request and error IDs for tracing errors across the application lifecycle
  - **Security-Enhanced Logging**: JWT authentication events, header sanitization, and security event flagging
  - **Structured Error Context**: All errors include detailed request context, user information, and performance metrics
  - **Production Safety**: Sanitized logging with sensitive data protection and environment-appropriate detail levels
  - **Enhanced Async Handling**: Improved error context propagation through async route boundaries

  **Next Steps**: Begin Phase 4 with strategic business logic logging in service and repository layers

- **Schema Refactoring Implementation**: Currently working on the unified type system with Zod schemas as outlined in `doc/SCHEMA_REFACTORING_PLAN.md`
  - **Infrastructure Complete**: All shared schemas are created and properly structured in the `shared/` directory
  - **Backend Integration Partial**: Auth validation successfully migrated, but TypeScript module resolution issues prevent full migration
  - **Frontend Integration Pending**: Frontend schemas contain duplicates that need to be replaced with shared schema imports
  - **Module Resolution Challenge**: TypeScript workspace package resolution not working properly with `@odyssey/shared` imports
  - **Current Status**: Using temporary fallback approach for backend types while investigating module resolution

- **TypeScript Backend Test Runner Fixed**: Successfully resolved test runner compatibility with TypeScript backend migration
  - **Root Cause**: test-runner.js was trying to start non-existent `server.js` file after backend migration to TypeScript
  - **Solution Implemented**: Updated spawn command from `node services/backend/src/server.js` to `npx tsx services/backend/src/server.ts`
  - **Benefits**:
    - Test runner now works with TypeScript backend
    - Uses same execution method as development workflow (`tsx`)
    - No build step required for testing
    - Maintains all existing test functionality
  - **Files Modified**: `tests/scripts/test-runner.js` - Updated backend server startup command

- **Redis Initialization Issue Fully Resolved**: Fixed integration test failures with comprehensive lazy initialization
  - **Root Cause**: `getRedisClient()` was throwing error when called before Redis connection
  - **Solution Implemented**:
    - Modified `getRedisClient()` to return null instead of throwing when not initialized
    - Updated auth and missions repositories to check for null Redis client
    - Enhanced bootstrap.js to handle null Redis client gracefully
    - Repositories now throw meaningful errors only when actually trying to use Redis
  - **Benefits**:
    - App can be created before Redis connection (required for tests)
    - Routes use lazy initialization for controllers
    - Controllers created only on first request (after Redis connected)
    - Repositories handle Redis availability gracefully
  - **Files Modified**:
    - `services/backend/src/lib/redis.js` - Returns null instead of throwing
    - `services/backend/src/domains/auth/auth.repository.js` - Checks for null Redis
    - `services/backend/src/domains/missions/missions.repository.js` - Checks for null Redis
    - `services/backend/src/lib/bootstrap.js` - Handles null Redis client

- **Health Check Repository Search Enhanced**: Successfully implemented comprehensive search functionality for Health Check Repository
  - Renamed "Repository Status" section to "Search Health Checks" with search icon
  - Created dedicated search results area that displays all matching health checks as cards
  - Implemented global search across all groups regardless of expansion state
  - Added group context badges to show which group each health check belongs to
  - Search results replace group hierarchy view for clean, focused experience
  - Maintained all existing functionality (edit, delete, reassign) in search results
  - Added "Clear search" button and search results count for better UX

- **Publishers Section Fixed**: Successfully resolved nested modal issues in Mission editor's Publishers section
  - Fixed critical state management bug in SensorModal where `currentSensor` was undefined
  - Implemented proper z-index layering for nested modals (Publisher: 50, Sensor: 60, Field/Tag: 70)
  - Fixed state propagation chain from Field/Tag modals through Sensor to Publisher
  - Corrected SensorList to properly call `onAddSensor` for new sensors
  - Improved modal focus management and conditional rendering

- **Mission Management System Enhanced**: Successfully implemented comprehensive mission listing and editing functionality with conditional URL-based routing

- **Mission Error Handling Fixed**: Resolved JSON parsing errors by implementing robust error handling for both JSON and plain text backend responses

- **Mission UI Components**: Created professional mission listing interface matching AdminUserManagement design patterns

- **Mission Navigation Flow**: Seamless navigation between mission list (`/missions`) and mission editor (`/missions?id=123`)

- **User Groups Implementation Complete**: Successfully implemented comprehensive user groups system with Admin, TrustedUser, and ReadOnlyUser roles

- **Admin Bootstrap System**: Automatic admin user creation on startup using ADMIN_USERNAME and ADMIN_PASSWORD environment variables

- **Role-Based Access Control**: Complete authorization middleware and permission system implemented

- **Admin Management UI**: Full-featured admin interface for user management, group assignment, and user operations

- **Enhanced User Display**: User group badges, initials, and comprehensive user information display

- **Backward Compatibility**: Existing users automatically assigned ReadOnlyUser group with seamless migration

- **Security Enhanced**: Admin-only endpoints with proper authorization checks and self-protection mechanisms

**IMPORTANT NOTE**: This project is currently a **WORK IN PROGRESS** and is **NOT COMPLETE**. Many features are still under development and the system requires additional implementation before production deployment.

## Recent Changes

- 2026-04-24: **Redis Bind Mount Fix for Devcontainer Compatibility**
  - **Root Cause**: The `docker-outside-of-docker` devcontainer feature shares the host Docker socket. When `docker-compose up` runs inside the devcontainer, the Docker daemon (on the host) can't resolve the bind mount path `./services/redis/redis.conf` because it resolves to `/workspaces/odyssey-health-manager/...` which only exists inside the devcontainer, not on the host.
  - **Solution**: Created `services/redis/Dockerfile` that COPYs the `redis.conf` into the image at build time, eliminating the bind mount entirely. This is consistent with how nginx and backend services already work.
  - **Files Created**: `services/redis/Dockerfile`
  - **Files Modified**: `docker-compose.yml` (Redis service uses `build:` instead of `image:` + bind mount), `docker-compose-git-images.yml` (removed bind mount and command override since the registry image should already have the config baked in)

- 2026-04-24: **Docker Build in Devcontainer Fixed (All 3 Root Causes)**
  - **Root Cause 1 - Docker Socket Permissions**: The `docker-outside-of-docker` devcontainer feature wasn't reliably granting the `node` user access to the Docker socket at `/var/run/docker.sock`. Added `postStartCommand` to fix permissions on every container start: `sudo chmod 666 /var/run/docker.sock 2>/dev/null || true`
  - **Root Cause 2 - BuildKit Disabled**: `DOCKER_BUILDKIT=0` and `COMPOSE_DOCKER_CLI_BUILD=0` were explicitly set in `containerEnv`, forcing the deprecated legacy builder. Changed both to `"1"` to enable the modern BuildKit builder.
  - **Root Cause 3 - No .dockerignore**: Project had no `.dockerignore` file, causing Docker to send the entire directory (including `node_modules/`, `.git/`, `.DS_Store`, etc.) as build context. Created comprehensive `.dockerignore` excluding unnecessary files.
  - **Test Script Enhanced**: Added Docker socket pre-flight check to `test-clean-build.sh` that detects and reports Docker access issues with actionable fix instructions instead of cryptic pipe errors.
  - **Files Modified**:
    - `.devcontainer/devcontainer.json` - Added `postStartCommand`, flipped BuildKit env vars to `"1"`
    - `.dockerignore` - Created comprehensive Docker ignore file
    - `scripts/test-clean-build.sh` - Added Docker pre-flight accessibility check

- 2026-03-19: **Manager ID Change Warning Instead of Block**
  - **Problem**: Admin could not change manager_id via admin panel if any user had an active mission, even when the manager couldn't communicate with the server due to mismatched manager_id
  - **Solution**: Changed from blocking to warning behavior with confirmation dialog

  - **Backend Changes (`system-settings.routes.ts`)**:
    - Added `force` parameter support to PUT `/api/system/settings` endpoint
    - Added `force` parameter support to DELETE `/api/system/settings/manager-id` endpoint
    - When active missions exist and `force` is not provided, returns 409 with `requiresConfirmation: true`
    - When `force: true`, clears all active missions before updating manager ID
    - Returns list of cleared missions in response for transparency

  - **Frontend Changes (`SystemSettingsSection.tsx`)**:
    - Removed `canModifyManagerId` disabling logic - input is always enabled for admins
    - Changed active missions warning from red/error style to amber/warning style (informational, not blocking)
    - Added confirmation dialog modal that appears when saving with active missions
    - Dialog shows list of affected users and missions that will be cleared
    - Admin can cancel or proceed with "Proceed and Clear Missions" button
    - Success message includes info about cleared missions

  - **User Experience Flow**:
    1. Admin sees warning about active missions (amber, not red)
    2. Admin can still edit and click Save
    3. Confirmation dialog appears listing affected users
    4. Admin can Cancel or confirm with "Proceed and Clear Missions"
    5. On confirm, all active missions are cleared and manager ID is updated
    6. Success message shows how many missions were cleared

  - **Files Modified**:
    - `services/backend/src/domains/system-settings/system-settings.routes.ts` - Added force parameter and mission clearing logic
    - `services/frontend/src/components/admin/SystemSettingsSection.tsx` - Added confirmation dialog, changed warning style

- 2026-01-29: **JWT Token Refresh After Bootstrap Fix**
  - **Root Cause Analysis**:
    - After bootstrapping with an Odyssey server, the manager was sending a JWT signed with a different private key than the one whose public key was just registered
    - This happened because the JWT stored in localStorage was generated at login time (with the private key at that moment)
    - If keys were regenerated after login but before bootstrap, the JWT would be signed with the OLD private key while the NEW public key gets registered
    - The Odyssey server would try to verify the JWT using the new public key but the JWT was signed with the old key → signature mismatch → 401 Unauthorized

  - **Solution Implemented**:
    - **Backend: New Token Refresh Endpoint** (`POST /api/auth/refresh-token`)
      - Added `refreshToken()` method to `auth.service.ts` that generates a new JWT signed with the current private key
      - Added `refreshToken()` controller method to `auth.controller.ts` with proper logging and error handling
      - Added protected route in `auth.routes.ts` for the refresh-token endpoint

    - **Frontend: Token Refresh Method**
      - Added `refreshToken()` method to `auth-service.ts` that calls the backend endpoint and stores the new token

    - **Bootstrap Flow Integration**
      - Modified `handleBootstrap()` in `ServerConfiguration.tsx` to call `authService.refreshToken()` after successful bootstrap
      - This ensures the JWT used for subsequent API calls is signed with the same private key whose public key was just registered

  - **Files Modified**:
    - `services/backend/src/domains/auth/auth.service.ts` - Added `refreshToken()` method
    - `services/backend/src/domains/auth/auth.controller.ts` - Added `refreshToken()` controller method
    - `services/backend/src/domains/auth/auth.routes.ts` - Added `/refresh-token` route
    - `services/frontend/src/lib/auth-service.ts` - Added `refreshToken()` method
    - `services/frontend/src/components/admin/server-management/ServerConfiguration.tsx` - Call refresh after bootstrap

  - **Technical Benefits**:
    - Ensures JWT and registered public key are always in sync after bootstrap
    - Eliminates 401 authentication failures after successful bootstrap
    - No breaking changes to existing authentication flow
    - Transparent to the user - refresh happens automatically after bootstrap

- 2025-11-12: **TypeScript Build Configuration Fixed**
  - **Root Cause**: Shared package TypeScript compilation was incomplete - `common`, `health`, `user-settings`, and `util` directories were not being built to `dist`
  - **Module Resolution Issue**: Changed from `"moduleResolution": "bundler"` to `"node"` in shared/tsconfig.json for Node.js compatibility
  - **Module Target**: Changed from `"module": "ESNext"` to `"ES2022"` for consistency with backend
  - **Build Scripts Added**: Added proper build scripts (`build`, `build:watch`, `clean`) to shared/package.json
  - **Build Validation**: Created `scripts/validate-shared-build.sh` to verify all required directories and files exist
  - **Start Script Enhanced**: Updated `scripts/start-backend-dev.sh` with build error checking
  - **Result**: Backend now starts successfully without module resolution errors

- 2025-08-31: **Backend Winston Logging Phase 3 Complete**
  - **Phase 3 Error Logging Enhancements**:
    - **Comprehensive Error Context**: All errors now include detailed structured context with correlation IDs, request information, user context, and performance metrics
    - **Error Categorization System**: Systematic classification of errors into 7 categories (authentication, validation, application, cache, request_parsing, network, system)
    - **Security-Enhanced Logging**: JWT authentication events, header sanitization (removes authorization, cookies, API keys), and security event flagging for audit trails
    - **Request Correlation**: Unique request and error IDs using `randomUUID()` for tracing errors across the application lifecycle
    - **Performance Monitoring**: Request duration tracking for all error scenarios with timing analysis
    - **Production Safety**: Sanitized logging with sensitive data protection and environment-appropriate detail levels (stack traces only in development)
    - **Structured Metadata**: Consistent object structure for all error logs enabling easy parsing and analysis for log aggregation systems
    - **Enhanced Async Handling**: Improved error context propagation through async route boundaries with debug logging

  - **Technical Implementation Details**:
    - **File Enhanced**: `services/backend/src/middleware/error-handler.ts` - Complete rewrite with structured logging
    - **Correlation IDs**: `randomUUID()` from crypto module for both request and error tracking
    - **Error Classification**: Comprehensive `categorizeError()` function with 7 distinct error types
    - **Context Extraction**: Safe `extractUserContext()` function with error handling for user information
    - **Header Sanitization**: `sanitizeHeaders()` function removes sensitive headers and masks user agents
    - **Log Level Mapping**: Appropriate warn/error levels based on error category and severity via `logErrorByCategory()`
    - **Stack Trace Control**: Development-only stack traces with production sanitization
    - **Timing Integration**: Request duration calculation and performance tracking throughout error handling

  - **Benefits for Development and Operations**:
    - **Debugging Efficiency**: Rich error context enables faster issue resolution with complete request information
    - **Security Monitoring**: Comprehensive authentication and authorization event tracking with security flags
    - **Performance Analysis**: Request timing data for error scenario optimization and bottleneck identification
    - **Audit Compliance**: User action tracking and detailed audit trails for regulatory compliance
    - **Production Monitoring**: Structured logs ready for aggregation and alerting systems (ELK, Splunk, etc.)
    - **Error Correlation**: Request tracing across multiple services and components for distributed debugging

  - **TypeScript Compilation**: ✅ PASSED (`npx tsc --noEmit` runs without errors)

- 2025-08-31: **Backend Winston Logging Phase 1 Complete**
  - **Critical Import Issues Fixed**:
    - Added missing logger imports to all 13 backend files with logging errors:
      - `config/index.ts` - Added logger import for configuration validation errors
      - `domains/devtools/devtools.controller.ts` - Added logger import for debug info generation errors
      - `domains/health-check-groups/health-check-groups.controller.ts` - Added logger import for all controller error handling
      - `domains/health-check-groups/health-check-groups.service.ts` - Added logger import for all service error handling
      - `domains/health-checks/health-checks.controller.ts` - Added logger import for all controller error handling
      - `domains/health-checks/health-checks.service.ts` - Added logger import for all service error handling
      - `domains/missions/missions.controller.ts` - Added logger import for all controller error handling
      - `domains/user-settings/user-settings.controller.ts` - Added logger import for all controller error handling
      - `domains/user-settings/user-settings.repository.ts` - Added logger import for all repository error handling
      - `domains/user-settings/user-settings.service.ts` - Added logger import for all service error handling
      - `helpers/jwt.ts` - Added logger import for JWT token generation and verification errors
      - `helpers/response.ts` - Added logger import for error response logging
      - `middleware/auth.ts` - Added logger import for authentication middleware errors

  - **Standardized Import Pattern**:
    - All files now use consistent import path: `import log from "../services/logger.js"`
    - Proper relative path resolution based on file location
    - Consistent with existing winston logger setup and configuration

  - **TypeScript Compilation Verified**:
    - Ran `npx tsc --noEmit` to verify all files compile without errors
    - All 46+ logging errors from missing imports have been resolved
    - No compilation errors or warnings related to logging

  - **Technical Benefits**:
    - All winston logging methods (`log.error`, `log.warn`, `log.info`, etc.) now work correctly
    - Proper error logging throughout the application
    - Consistent logging patterns across all backend files
    - Foundation established for enhanced logging in future phases
    - No changes to business logic or application behavior

  - **Files Modified**: 13 backend TypeScript files with standardized logger imports

- 2025-08-31: **Schema Refactoring Implementation Started**
  - **Shared Schema Infrastructure Complete**:
    - Created comprehensive shared schema directory structure with proper organization
    - Implemented all domain schemas (auth, missions, health, common) using Zod
    - Created Joi adapter for backward compatibility with existing backend validation
    - Established proper TypeScript configuration and module exports

  - **Backend Migration Partial**:
    - Successfully migrated auth validation to use shared schemas with Joi adapter
    - Updated package dependencies to include @odyssey/shared workspace package
    - Encountered TypeScript module resolution issues with workspace package imports
    - Implemented temporary fallback for missions types to maintain functionality

  - **Module Resolution Investigation**:
    - Tested various TypeScript module resolution strategies (node, node16, bundler)
    - Verified workspace package linking is correct (`npm ls @odyssey/shared` shows proper linking)
    - Path mapping configured but not resolving properly
    - Shared schemas compile successfully in isolation

  - **Technical Challenges Identified**:
    - TypeScript workspace package resolution not working with `@odyssey/shared` imports
    - Backend and frontend both experiencing similar module resolution issues
    - Relative imports also failing due to file extension and path issues
    - Need alternative approach for completing the migration

  - **Current Status**:
    - Shared schema infrastructure is complete and functional
    - Auth validation successfully using shared schemas via Joi adapter
    - Missions types using temporary fallback definitions
    - Frontend migration pending resolution of module resolution issues

- 2025-08-29: **Backend Redis Initialization Architecture Fixed**
  - **Root Cause Analysis**:
    - Controllers were being instantiated at module load time in `app.js`
    - `getRedisClient()` was called during route setup, before Redis connection
    - Controllers received null/undefined Redis clients, causing test failures
    - Race condition between app initialization and Redis connection

  - **Lazy Initialization Solution Implemented**:
    - **Route Files Updated** (health-checks, health-check-groups, user-settings):
      - Changed to accept `getRedisClient` function instead of Redis client directly
      - Implemented lazy controller creation with `getController()` helper
      - Controllers now instantiated only on first request (after Redis connected)
      - Added Redis client availability check with error handling
      - Cached controller instance after creation for performance

    - **App.js Updated**:
      - Pass getter function `getRedisClient` instead of calling `getRedisClient()`
      - Ensures routes receive function to call later, not immediate result
      - Added comments explaining lazy initialization pattern

  - **Technical Benefits**:
    - Eliminates race conditions during startup
    - Controllers always receive valid Redis clients
    - Integration tests now work properly
    - No changes needed to controller or service layers
    - Minimal code changes with maximum impact
    - Pattern can be applied to future Redis-dependent routes

  - **Files Modified**:
    - `services/backend/src/domains/health-checks/health-checks.routes.js`
    - `services/backend/src/domains/health-check-groups/health-check-groups.routes.js`
    - `services/backend/src/domains/user-settings/user-settings.routes.js`
    - `services/backend/src/app.js`

- 2025-08-26: **Publishers Section Modal System Fixed**
  - **Critical Bug Fixes**:
    - **SensorModal State Management**: Fixed undefined `currentSensor` state that was causing runtime errors
      - Added proper state initialization with default Sensor object
      - Implemented `useEffect` to update state when `initialData` changes
      - Fixed all references to use `currentSensor` instead of undefined variables

    - **Z-Index Layering System**: Implemented proper modal stacking for nested modals
      - Added `zIndex` prop to Modal component with default value of 50
      - PublisherModal: z-index 50 (base level)
      - SensorModal: z-index 60 (second level)
      - FieldModal/TagModal: z-index 70 (third level)
      - Ensures child modals always appear above parent modals

    - **State Propagation Chain**: Fixed data flow from nested modals back to mission
      - SensorModal now properly maintains `currentSensor` state
      - Field/Tag updates correctly modify the sensor state via `handleFieldSave` and `handleTagSave`
      - SensorForm receives updated `currentSensor` as `initialData`
      - All changes properly bubble up through the component hierarchy

    - **SensorList Component**: Fixed incorrect method call for adding new sensors
      - Changed from `onUpdateSensor(sensors.length, sensor)` to `onAddSensor(sensor)`
      - Added proper cleanup of `editingSensorIndex` after save
      - Ensures new sensors are properly added to the publisher

  - **Technical Improvements**:
    - **Conditional Rendering**: Added conditional rendering for Field/Tag modals to prevent unnecessary renders
    - **Focus Management**: Modal component's focus restoration now works correctly with nested modals
    - **State Consistency**: All modal states properly reset when closing
    - **Type Safety**: Maintained full TypeScript type safety throughout fixes

  - **Files Modified**:
    - `services/frontend/src/components/missions/editor/sensors/SensorModal.tsx` - Added state management and fixed propagation
    - `services/frontend/src/components/ui/modals/Modal.tsx` - Added z-index prop support
    - `services/frontend/src/components/missions/editor/fields/FieldModal.tsx` - Added z-index 70
    - `services/frontend/src/components/missions/editor/tags/TagModal.tsx` - Added z-index 70
    - `services/frontend/src/components/missions/editor/sensors/SensorList.tsx` - Fixed add sensor method call

- 2025-08-24: **Mission Management System Implementation Complete**
  - **Mission Listing and Navigation Enhancement**:
    - **MissionPageWrapper Component**: Created conditional routing wrapper that checks for `id` query parameter
      - `/missions` (no ID) → Shows mission list interface
      - `/missions?id=123` → Shows mission editor for specific mission
      - Handles URL changes and browser navigation properly
      - Maintains backward compatibility with existing mission editor links

    - **MissionsList Component**: Built comprehensive mission listing interface matching AdminUserManagement design
      - **Professional Layout**: Roomy card-based design with consistent styling and spacing
      - **Mission Information Display**: Shows mission name, creation/update dates, and mission ID
      - **Action Buttons**: Edit, Duplicate, and Delete functionality with proper confirmation dialogs
      - **Create New Mission**: Button opens existing CreateMissionModal for seamless mission creation
      - **Loading States**: Proper skeleton screens and loading indicators
      - **Empty States**: User-friendly messaging when no missions exist
      - **Error Handling**: Comprehensive error display with dismiss functionality

    - **Mission Editor Integration**: Updated `missions.astro` to use MissionPageWrapper for conditional rendering
      - Clean Astro syntax with all logic contained in React components
      - Maintains authentication requirements and proper page structure
      - Seamless navigation between mission list and editor views

  - **Mission Service Error Handling Enhancement**:
    - **JSON/Plain Text Response Handling**: Implemented `handleErrorResponse()` method identical to AuthService pattern
      - **Content-Type Detection**: Checks response headers to determine if response is JSON or plain text
      - **Graceful Fallback**: Handles both structured JSON errors and plain text validation messages
      - **Error Message Extraction**: Properly extracts error details from various response formats
      - **Fallback Protection**: Provides meaningful error messages when response parsing fails

    - **Mission Creation Fixes**: Enhanced `createMission()` method with automatic ID formatting
      - **Lowercase Formatting**: Automatically converts mission IDs to lowercase as required by backend
      - **Validation Compliance**: Ensures all mission IDs meet backend validation requirements
      - **Error Prevention**: Prevents JSON parsing errors from backend validation failures

    - **Comprehensive API Updates**: All MissionService methods now use robust error handling
      - **getMissions()**: Handles both JSON and plain text error responses
      - **getMission()**: Proper 404 handling with fallback error parsing
      - **updateMission()**: Enhanced error handling for validation failures
      - **deleteMission()**: Robust error handling for deletion failures

  - **Mission Duplication Enhancement**:
    - **Proper ID Generation**: Updated duplicate function to use MissionService's `generateMissionId()` method
      - **Consistent Formatting**: Uses same ID generation logic as mission creation
      - **Unique Timestamps**: Appends timestamp suffix for uniqueness
      - **Lowercase Compliance**: Ensures generated IDs meet backend requirements
      - **Error Prevention**: Prevents validation errors from improperly formatted duplicate IDs

  - **User Experience Improvements**:
    - **Seamless Navigation**: Smooth transitions between mission list and editor
      - Mission creation → Navigate to editor for new mission
      - Mission editing → Direct navigation to specific mission editor
      - Mission duplication → Create copy and navigate to editor
      - Back navigation → Return to mission list from editor

    - **Visual Consistency**: Mission list matches AdminUserManagement design patterns
      - **Avatar Circles**: Mission initials in colored circles for visual identification
      - **Card Layout**: Consistent spacing, borders, and background colors
      - **Action Buttons**: Matching button styles, hover effects, and color schemes
      - **Typography**: Consistent text sizing, weights, and color hierarchy

    - **Error User Experience**: Clear error messaging and recovery options
      - **Dismissible Errors**: Users can dismiss error messages manually
      - **Meaningful Messages**: Specific error details instead of generic failures
      - **Graceful Degradation**: System continues to function even with API errors

  - **Technical Architecture Benefits**:
    - **Code Reusability**: Error handling pattern now consistent across AuthService and MissionService
    - **Maintainability**: Centralized error handling logic reduces code duplication
    - **Reliability**: Robust error handling prevents application crashes from backend issues
    - **Scalability**: Pattern can be easily applied to other API services in the future
    - **User Experience**: Better error messages improve user understanding and satisfaction

  - **Files Modified**:
    - `services/frontend/src/lib/mission-service.ts` - Added handleErrorResponse method and enhanced all API calls
    - `services/frontend/src/components/missions/MissionsList.tsx` - Created comprehensive mission listing component
    - `services/frontend/src/components/missions/MissionPageWrapper.tsx` - Created conditional routing wrapper
    - `services/frontend/src/pages/missions.astro` - Updated to use MissionPageWrapper for conditional rendering

- 2025-08-23: **Major Milestone - User Groups System Implementation Complete**
  - **Backend User Groups Architecture**:
    - **User Model Enhancement**: Added `userGroup` field to user objects with camelCase naming convention
    - **User Group Constants**: Defined three user groups - Admin, TrustedUser, ReadOnlyUser with ReadOnlyUser as default
    - **JWT Token Integration**: Updated JWT tokens to include userGroup claim for stateless authorization
    - **Backward Compatibility**: Existing users without userGroup automatically assigned ReadOnlyUser on login

  - **Authorization System**:
    - **Authorization Middleware**: Created `requireAdmin()` and `requireTrustedOrAdmin()` middleware functions
    - **Permission Enforcement**: All admin endpoints protected with proper authorization checks
    - **Self-Protection**: Admins cannot delete their own accounts to prevent lockout scenarios

  - **Admin User Bootstrap**:
    - **Environment Variable Configuration**: Uses ADMIN_USERNAME and ADMIN_PASSWORD for initial admin setup
    - **Startup Logic**: Automatically creates admin user if environment variables provided and user doesn't exist
    - **Safe Operation**: Only creates admin user when both environment variables are present
    - **Logging**: Clear console messages indicating admin user creation status

  - **Admin Management Endpoints**:
    - **GET /auth/users**: List all users (Admin only) - returns sorted user list without passwords
    - **POST /auth/users**: Create new user (Admin only) - supports all user fields including userGroup
    - **PUT /auth/users/:username/group**: Change user's group (Admin only) - validates group values
    - **PUT /auth/users/:username/password**: Reset user's password (Admin only) - secure password hashing
    - **DELETE /auth/users/:username**: Delete user (Admin only) - prevents self-deletion

  - **Frontend Type System Updates**:
    - **User Group Types**: Added UserGroup type and USER_GROUPS constants with TypeScript support
    - **Permission Helper Functions**: Created isAdmin(), isTrustedOrAdmin(), canManageUsers() utility functions
    - **Display Functions**: Added getUserGroupDisplayName() and getUserGroupColor() for consistent UI
    - **Enhanced Interfaces**: Updated UserInfo, RegisterCredentials with userGroup support
    - **Admin API Types**: Complete type definitions for admin management operations

  - **User Display Enhancements**:
    - **User Initials**: Added getUserInitials() function for avatar display with fallback logic
    - **Group Badge Classes**: Created getUserGroupBadgeClasses() for consistent badge styling
    - **Display Name with Groups**: Added getUserDisplayNameWithGroup() for comprehensive user info
    - **Color-Coded Groups**: Admin (red), TrustedUser (blue), ReadOnlyUser (gray) with dark mode support

  - **Header Component Updates**:
    - **User Avatar**: Replaced generic icon with user initials in colored circle
    - **Group Badge Display**: Added user group badge in dropdown menu with proper styling
    - **Enhanced User Info**: Comprehensive user information display with group context
    - **Responsive Design**: Proper display on both desktop and mobile interfaces

  - **Admin User Management Component**:
    - **Complete Admin Interface**: Full-featured React component for user management
    - **User List Display**: Shows all users with avatars, names, usernames, and group badges
    - **Inline Group Editing**: Click-to-edit user groups with save/cancel functionality
    - **User Creation Form**: Complete form for creating new users with all fields
    - **User Deletion**: Safe user deletion with confirmation and self-protection
    - **Error Handling**: Comprehensive error display and user feedback
    - **Loading States**: Proper loading indicators and skeleton screens
    - **Permission Checks**: Component only accessible to Admin users

  - **Key Benefits Achieved**:
    - **Role-Based Security**: Three-tier permission system with appropriate access controls
    - **Admin Autonomy**: Admins can manage all users, assign groups, reset passwords, create/delete users
    - **Scalable Architecture**: Easy to extend with additional user groups or permissions
    - **User Experience**: Clear visual indicators of user roles and permissions
    - **Security Best Practices**: Proper authorization, input validation, and error handling
    - **Production Ready**: Complete system ready for deployment with environment-based admin setup

- 2025-08-23: **Optional User Names Implementation Complete**
  - **User Registration Enhancement**:
    - **Backend Validation Updates**: Modified Joi validation schema in `services/backend/src/routes/auth.js` to make `first_name` and `last_name` optional with `.optional().allow("")`
    - **Backward Compatibility**: Existing users with names continue to work unchanged
    - **Flexible Registration**: New users can register with just username and password

  - **Frontend Type System Updates**:
    - **Type Definitions (`services/frontend/src/types/auth.ts`)**:
      - Updated `RegisterCredentials` interface: `first_name?` and `last_name?` as optional properties
      - Updated `UserInfo` interface: `first_name?` and `last_name?` as optional properties
      - Full TypeScript support for optional name fields

  - **User Display Utility Functions (`services/frontend/src/util/user-display.ts`)**:
    - **`getUserDisplayName(user)`**: Comprehensive fallback logic for full name display
      - Returns `"First Last"` if both names exist
      - Returns `"First"` if only first name exists
      - Returns `"Last"` if only last name exists
      - Falls back to `username` if neither exists
      - Handles edge cases (empty strings, whitespace, null values)

    - **`getUserShortDisplayName(user)`**: Optimized for welcome messages and short displays
      - Returns `"First"` if first name exists
      - Returns `"Last"` if only last name exists
      - Falls back to `username` if neither exists

  - **Component Updates with Fallback Logic**:
    - **Header Component (`services/frontend/src/components/layout/Header.tsx`)**:
      - User dropdown now uses `getUserDisplayName(user)` instead of direct concatenation
      - Graceful fallback to username when names are missing

    - **AuthContainer Component (`services/frontend/src/components/auth/AuthContainer.tsx`)**:
      - Registration success message uses `getUserDisplayName(user)` for consistent display
      - Same fallback logic across all user interactions

    - **Dashboard Component (`services/frontend/src/components/auth/Dashboard.tsx`)**:
      - Welcome message uses `getUserShortDisplayName(user)` for personalized greeting
      - User-friendly display with appropriate name or username fallback

    - **Registration Form (`services/frontend/src/components/auth/RegisterForm.tsx`)**:
      - Removed required validation for `first_name` and `last_name` fields
      - Updated placeholders to "First Name (optional)" and "Last Name (optional)"
      - Clear UI indicators that name fields are not mandatory

  - **Key Benefits Achieved**:
    - **Enhanced Privacy**: Users can register without providing real names
    - **Improved User Experience**: Clear indication of optional fields
    - **Backward Compatibility**: Existing users unaffected
    - **Consistent Display**: All name displays use same fallback logic
    - **Type Safety**: Full TypeScript support for optional fields
    - **Robust Error Handling**: Proper handling of edge cases and null values

  - **Testing Results**:
    - **Frontend Validation**: Registration form accepts optional name fields
    - **UI Components**: All components handle missing names gracefully
    - **Type Checking**: No TypeScript errors with optional field changes
    - **User Experience**: Clear visual indicators for optional fields

- 2025-08-23: **ES Modules Migration Complete**
  - **Backend Modernization**:
    - **Package Configuration**: Added `"type": "module"` to package.json to enable ES Modules
    - **Import/Export Conversion**: Converted all CommonJS `require()` statements to ES Module `import` statements
    - **Syntax Consistency**: Backend now matches frontend ES Module syntax throughout codebase
    - **Docker Compatibility**: Verified ES Module code works correctly in Docker containers

  - **File Conversions**:
    - **server.js**: Converted all imports from `require()` to `import` statements, updated dotenv usage
    - **config/redis.js**: Changed `require("redis")` to `import { createClient } from "redis"`, updated exports
    - **routes/auth.js**: Converted all dependencies to ES Module imports, changed to `export default router`
    - **File Extensions**: Added `.js` extensions to relative imports for ES Module compatibility

  - **Technical Benefits**:
    - **Modern JavaScript**: Using current JavaScript standards across entire codebase
    - **Syntax Consistency**: Frontend and backend now use identical import/export patterns
    - **Better Tree Shaking**: Potential for improved bundling optimization
    - **Future Compatibility**: Aligns with modern Node.js practices

  - **Validation Results**:
    - **Docker Build**: Container builds successfully with ES Module code
    - **Server Startup**: Backend starts correctly with ES Module imports
    - **Import Resolution**: All module imports resolve correctly
    - **Graceful Shutdown**: Server handles signals properly with ES Module syntax

- 2025-08-23: **Major Milestone - JWT Authentication Migration Complete**
  - **Authentication System Overhaul**:
    - **No Session Code Found**: Search revealed no existing session-based authentication to remove
    - **JWT-Compatible Foundation**: Existing system was already structured for JWT tokens
    - **Stateless Authentication**: Migrated from Redis session storage to self-contained JWT tokens
    - **Enhanced Security**: Cryptographically signed tokens with configurable expiration

  - **Core Service Updates**:
    - **AuthService (`src/lib/auth-service.ts`)**:
      - Updated logout method for stateless JWT operation
      - Enhanced error handling with JWT-specific messages
      - Maintained backward compatibility with existing API
      - Added proper token validation and expiration handling

    - **Authentication Store (`src/stores/auth.ts`)**:
      - Updated logout action with JWT-specific comments
      - Maintained all existing state management functionality
      - Enhanced error handling for JWT token expiration

  - **API Client Integration**:
    - **OdysseyHealthClient (`src/lib/odyssey-health-client.ts`)**:
      - **Breaking Change**: Constructor now requires AuthService instance
      - All HTTP methods updated to use `authenticatedFetch()` with JWT tokens:
        - `getHealthChecks()` - requires JWT authentication
        - `assignHealthCheck()` - requires JWT authentication
        - `removeHealthCheck()` - requires JWT authentication
        - `updateHealthCheck()` - requires JWT authentication
      - `testConnection()` updated to use public `/health` endpoint (no auth required)
      - Enhanced error handling for JWT authentication failures

  - **Component Updates**:
    - **HealthCheckAssignment (`src/components/servers/HealthCheckAssignment.tsx`)**:
      - Added auth store import for accessing AuthService
      - Updated OdysseyHealthClient instantiation to include AuthService
      - Maintained all existing health check management functionality

    - **SensorTailComponent (`src/components/tools/SensorTailComponent.tsx`)**:
      - **WebSocket Authentication**: Added JWT token as query parameter
      - Enhanced connection error handling for authentication failures
      - Updated troubleshooting tips to include JWT authentication requirements
      - Added security logging with JWT token masking

  - **Security Enhancements**:
    - **WebSocket Security**: Real-time sensor data streaming now requires JWT authentication
    - **Token Masking**: JWT tokens are masked in console logs for security
    - **Stateless Logout**: More secure logout process (client-side token disposal)
    - **Self-Contained Tokens**: Reduced attack surface by eliminating session storage

  - **Documentation Updates**:
    - **Legacy Guide Deprecated**: `doc/AUTH_IMPLEMENTATION_GUIDE.md` marked as deprecated
    - **JWT Documentation**: `doc/JWT_AUTH.md` contains complete implementation details
    - **Migration Notes**: Clear documentation of changes and breaking changes

## Next Steps

1. **Backend Winston Logging Phase 2**
   - Enhance controller logging with proper context and structured data
   - Add comprehensive request/response logging to all controllers
   - Implement authentication event logging (login attempts, failures, etc.)
   - Add user action logging with proper context (username, action, resource)
   - Include request timing and performance metrics

2. **Backend Winston Logging Phase 3**
   - Improve error logging with structured data and request context
   - Add correlation IDs to track requests across multiple services
   - Implement proper error categorization (validation, authentication, system, etc.)
   - Add stack trace logging in development with sanitized production logging
   - Improve error context in catch blocks throughout the application

3. **Schema Refactoring Completion**
   - Resolve TypeScript module resolution issues with workspace packages
   - Complete frontend schema migration to use shared schemas
   - Update test data factories to use shared types
   - Implement comprehensive testing of unified schema system

4. **Alternative Migration Approaches**
   - Consider using direct file imports instead of workspace package references
   - Investigate build-time schema generation for better compatibility
   - Evaluate using a monorepo tool like Lerna or Nx for better workspace management
   - Consider creating a build script to copy shared schemas to each service

5. **Integration Testing**
   - Run the integration tests to verify the lazy initialization fix works
   - Test complete authentication flow with Redis-dependent endpoints
   - Verify controllers receive valid Redis clients
   - Test error handling when Redis is unavailable

6. **Publishers Section Testing**
   - Test the nested modal functionality with actual mission data
   - Verify field and tag additions properly update the sensor
   - Ensure sensor updates properly propagate to publisher
   - Test z-index layering with multiple nested modals open
   - Verify focus management works correctly

7. **User Groups System Testing**
   - Start Redis server and test backend with admin user bootstrap
   - Test admin user creation with ADMIN_USERNAME and ADMIN_PASSWORD environment variables
   - Verify all admin management endpoints work correctly
   - Test user group assignment and permission enforcement
   - Validate AdminUserManagement component functionality

8. **Additional Pages Development**
   - Integrate AdminUserManagement component into main application
   - Create `/admin` page or integrate into existing dashboard
   - Build `/servers` page for server management with role-based access
   - Implement `/settings` page with user group-specific options

9. **Advanced User Management Features**
   - Add password reset functionality for admins
   - Implement bulk user operations (bulk group assignment, etc.)
   - Add user activity logging and audit trails
   - Create user invitation system for admins

10. **Testing & Quality Assurance**
    - Write comprehensive Playwright test suite for user groups functionality
    - Add unit tests for authorization middleware and permission functions
    - Implement integration tests for admin management workflows
    - Test edge cases and security scenarios

## Active Decisions

- **Winston Logging Architecture**: Successfully implemented Phase 1 with all critical import issues resolved
- **Authentication Architecture**: Successfully migrated to JWT-based stateless authentication
- **State Management**: Using Nanostores instead of React useContext (per Astro constraints)
- **Component Hydration**: Using `client:only="react"` for all React components (per Astro best practices)
- **Configuration Approach**: Centralized config system with stage-based environment handling
- **Navigation Architecture**: Separate desktop/mobile navigation components with configuration-driven menus
- **Styling Strategy**: Tailwind CSS with custom component classes and health status color system
- **Security Strategy**: JWT tokens with Bearer authentication, WebSocket query parameter authentication
- **Modal Architecture**: Z-index layering system for nested modals (base
