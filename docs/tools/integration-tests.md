# Integration Tests

Integration tests verify full-system behavior against a running Odyssey Health
stack.

## Location

```text
tests/integration/
```

## Command

```sh
pnpm integration:test
```

## Prerequisites

Start the development stack first:

```sh
pnpm compose:up
```

## What The Smoke Test Covers

The current root smoke test verifies:

- Odyssey Server health endpoint.
- Manager frontend delivery.
- Manager admin login through nginx.
- Authenticated Manager routes.
- Rules-based health-check create/fetch/delete through Manager API.

## When To Run

- After changing Compose, Dockerfiles, ports, or service wiring.
- After changing Manager API behavior.
- After changing auth or mission/health-check routes.
- Before using `pnpm check:full`.

## Related Docs

- [Testing](../developer/testing.md)
- [Browser Tests](./browser-tests.md)
