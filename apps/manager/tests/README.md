# Odyssey Health Manager - Testing Framework

This directory contains a minimal, easy-to-understand testing framework for the Odyssey Health Manager project.

## Quick Start

```bash
# Run integration tests (includes user registration test)
npm run test:integration

# Run all available tests
npm run test:all

# Run tests with coverage
npm run test:coverage
```

## Test Structure

```
tests/
├── integration/           # Integration tests (requires Redis + Backend)
│   └── auth.test.ts      # User registration integration test
├── helpers/              # Shared test utilities
│   └── test-setup.ts     # Test configuration and helpers
├── scripts/              # Test runner scripts
│   └── test-runner.js    # Main test orchestration
├── docker-compose.test.yml # Redis test container
├── vitest.config.ts      # Vitest configuration
└── README.md            # This file
```

## Integration Tests

Integration tests run against a real backend server and Redis instance:

- **Backend Server**: Runs on port `7501`
- **Redis Container**: Runs on port `7502`
- **Test Database**: Uses Redis DB `14` for isolation

### Current Integration Tests

**User Registration** (`tests/integration/auth.test.ts`):

- ✅ Register new user successfully
- ✅ Reject duplicate usernames
- ✅ Reject invalid data (missing fields)
- ✅ Reject weak passwords
- ✅ Allow optional name fields

## Test Environment

The test runner automatically:

1. **Starts Redis Container**: Docker container on port 7502
2. **Starts Backend Server**: TypeScript backend on port 7501
3. **Runs Tests**: Vitest with proper configuration
4. **Cleans Up**: Stops containers and processes

## Backend Logging for Debugging

Integration tests automatically capture backend logs to help debug test failures:

### Automatic Log Capture

- **Log Files**: Created in `tests/logs/` with unique timestamps
- **Format**: `backend-test-2025-08-30T20-03-46-683Z.log`
- **Content**: All backend stdout/stderr with timestamps
- **Cleanup**: Automatically keeps only the 5 most recent log files

### Log Output on Test Failures

When integration tests fail, the last 50 lines of backend logs are automatically displayed:

```bash
  BACKEND LOG TAIL (Last 50 lines)
[2025-08-30T20:03:53.112Z] STDERR: Registration error: Error: Username already exists
    at AuthService.registerUser (/workspaces/odyssey_health_manager/services/backend/src/domains/auth/auth.service.ts:40:13)
    at process.processTicksAndRejections (node:internal/process/task_queues:105:5)
    at async AuthController.register (/workspaces/odyssey_health_manager/services/backend/src/domains/auth/auth.controller.ts:28:7)
[2025-08-30T20:03:53.291Z] EXIT: code=null, signal=SIGTERM
Full log available at: /workspaces/odyssey_health_manager/tests/logs/backend-test-2025-08-30T20-03-46-683Z.log
```

### Manual Log Access

You can also manually inspect backend logs:

```bash
# List recent log files
ls -la tests/logs/

# View the most recent log
tail -50 tests/logs/backend-test-*.log

# View full log file
cat tests/logs/backend-test-2025-08-30T20-03-46-683Z.log
```

### Log Content

Each log entry includes:

- **Timestamp**: ISO format with millisecond precision
- **Stream Type**: `STDOUT` or `STDERR` labels
- **Content**: Original backend output (startup messages, errors, HTTP requests)
- **Process Events**: Backend startup, shutdown, and error conditions

This logging system makes it much easier to debug integration test failures by providing immediate access to backend error details that would otherwise be hidden.

## Environment Variables

Integration tests use these environment variables:

```bash
NODE_ENV=testing
PORT=7501                    # Backend test server
REDIS_HOST=localhost
REDIS_PORT=7502             # Test Redis port
REDIS_DB=14                 # Separate DB for tests
ADMIN_USERNAME=testadmin
ADMIN_PASSWORD=Test123!
```

## Requirements

- **Docker**: Required for Redis test container
- **Node.js**: 22+ with npm
- **TypeScript**: For backend compilation
- **Vitest**: 2.0+ with ESM support (configured to avoid CJS deprecation warnings)

## Available Scripts

```bash
# Integration tests only
npm run test:integration

# All tests (when more are added)
npm run test:all

# Tests with coverage report
npm run test:coverage

# Test setup (start containers manually)
npm run test:setup

# Test cleanup (stop containers manually)
npm run test:teardown
```

## Adding More Tests

### Integration Tests

Add new `.test.ts` files to `tests/integration/`:

```typescript
import { describe, it, expect, beforeAll } from "vitest";
import { makeRequest, waitForBackend } from "../helpers/test-setup";

describe("My New Integration Test", () => {
  beforeAll(async () => {
    await waitForBackend();
  });

  it("should test something", async () => {
    const response = await makeRequest("/some/endpoint", {
      method: "POST",
      body: JSON.stringify({ data: "test" }),
    });

    expect(response.status).toBe(200);
  });
});
```

### Unit Tests

Create `tests/unit/` directory and add pure unit tests (no external dependencies).

## Troubleshooting

### Docker Issues

```bash
# Check if Docker is running
docker info

# Manually start test Redis
npm run test:setup

# Check Redis container
docker ps | grep oh-manager-test-redis
```

### Backend Issues

```bash
# Check if backend dependencies are installed
cd services/backend && npm install

# Test backend manually
cd services/backend && npm run dev
```

### Port Conflicts

If ports 7501 or 7502 are in use, update the configuration in:

- `tests/scripts/test-runner.js`
- `tests/helpers/test-setup.ts`
- `tests/docker-compose.test.yml`

## Next Steps

This framework provides a solid foundation for testing. Consider adding:

1. **Unit Tests**: Test individual functions and classes
2. **More Integration Tests**: Login, missions, health checks
3. **E2E Tests**: Full user workflows with Playwright
4. **Performance Tests**: Load testing for API endpoints
