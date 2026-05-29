# Odyssey Integration Tests

Full-system tests for manager, server, contracts, and infrastructure.

`pnpm integration:test` runs a dependency-free smoke test against the Compose
stack in `infra/compose`.

`pnpm integration:test:browser` runs Playwright browser smoke tests against the
Manager UI in the same running Compose stack. The current browser suite covers
admin login, authenticated navigation, and rules-based health-check
create/delete through the UI.

Defaults:

- Manager: `http://127.0.0.1:6500`
- Server: `http://127.0.0.1:8000`
- Manager credentials: `admin` / `password`

Override with `MANAGER_BASE_URL`, `SERVER_BASE_URL`,
`MANAGER_ADMIN_USERNAME`, and `MANAGER_ADMIN_PASSWORD` when running against a
different stack.

When running from the root devcontainer, both smoke layers auto-detect the
Docker bridge gateway unless `MANAGER_BASE_URL` or `SERVER_BASE_URL` is set.
