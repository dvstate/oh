# Browser Tests

Browser tests verify Manager UI workflows in Chromium through Playwright.

## Location

```text
tests/integration/browser/
tests/integration/playwright.config.ts
```

## Command

```sh
pnpm integration:test:browser
```

## Prerequisites

Start the development stack first:

```sh
pnpm compose:up
```

The devcontainer bootstrap installs Playwright Chromium and required OS
dependencies.

## Current Coverage

The current browser smoke suite verifies:

- Manager UI loads.
- Admin user can sign in.
- Authenticated navigation works.
- Rules-based health-check create/delete works through the UI.

## Good Future Coverage

- Mission import.
- Mission activation and deactivation.
- Active mission data visibility.
- Sensor tail route.
- SSH terminal route.
- Manager-server registration/configuration workflows.

## Related Docs

- [Testing](../developer/testing.md)
- [Manager Overview](../user/manager-overview.md)
- [Integration Tests](./integration-tests.md)
