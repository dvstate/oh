# Odyssey Health Manager Scripts

This directory contains manager-only development helpers. Root monorepo setup,
full-stack Docker Compose, and production image builds are handled from the
monorepo root.

## Preferred Monorepo Commands

Run these from the repository root:

```bash
pnpm manager:dev
pnpm manager:dev:all
pnpm manager:dev:all:stop
pnpm manager:build
pnpm manager:test
pnpm compose:up
pnpm compose:down
```

## Local Manager Helpers

- `clean-all.sh`: removes manager build artifacts.
- `validate-shared-build.sh`: validates the manager shared package output.
- `start-all-dev.sh`: starts manager Redis, backend, and frontend for
  standalone manager development. Prefer `pnpm manager:dev:all` from the
  monorepo root.
- `stop-all-dev.sh`: stops standalone manager development services. Prefer
  `pnpm manager:dev:all:stop` from the monorepo root.
- `start-redis-dev.sh` / `stop-redis-dev.sh`: manage the manager Redis test
  container.
- `start-backend-dev.sh` / `stop-backend-dev.sh`: manage the manager backend
  process.
- `start-frontend-dev.sh` / `stop-frontend-dev.sh`: manage the manager frontend
  process.

## Ports

- Frontend: `http://localhost:6500`
- Backend: `http://localhost:6501`
- Standalone manager Redis helper: `localhost:6502`
