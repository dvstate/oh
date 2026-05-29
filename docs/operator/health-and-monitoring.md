# Health and Monitoring

Operators should verify both container health and application-level health.

## Local Health Checks

```sh
pnpm compose:ps
curl http://localhost:8000/system/health
curl http://localhost:6500
curl http://localhost:8087/ping
```

## What To Watch

| Area              | What to Check                                      |
| ----------------- | -------------------------------------------------- |
| Containers        | Running state, restart loops, health check status. |
| Manager UI        | Frontend loads and login works.                    |
| Manager backend   | Auth, mission, settings, and admin routes respond. |
| Odyssey Server    | `/system/health` responds.                         |
| Publisher traffic | Expected data arrives at the server.               |
| Redis             | Dependent services can connect.                    |
| InfluxDB          | Ping succeeds and writes do not fail.              |

## Smoke Tests

Use root integration tests to verify behavior:

```sh
pnpm integration:test
pnpm integration:test:browser
```

Use the full local gate when the stack is running:

```sh
pnpm check:full
```

## Related Docs

- [Integration Tests](../tools/integration-tests.md)
- [Browser Tests](../tools/browser-tests.md)
- [Operator Troubleshooting](./troubleshooting.md)
