# Server API

Odyssey Server exposes FastAPI-generated interactive API documentation whenever
the server is running.

## Interactive API Docs

Start the stack:

```sh
pnpm compose:up
```

Open:

| Interface    | URL                                  |
| ------------ | ------------------------------------ |
| Swagger UI   | `http://localhost:8000/docs`         |
| ReDoc        | `http://localhost:8000/redoc`        |
| OpenAPI JSON | `http://localhost:8000/openapi.json` |

## Common Endpoint Areas

| Area            | Purpose                                      |
| --------------- | -------------------------------------------- |
| System          | Health, status, version, and runtime checks. |
| Sensors         | Publisher sensor-data ingestion.             |
| Health Checks   | Mission-scoped health-check results.         |
| Alerts          | Alert state and acknowledgment workflows.    |
| Data Management | Archive and InfluxDB management APIs.        |
| Admin           | Manager and publisher registration.          |

## Authentication

Most endpoints require JWT authentication. Publishers and managers use different
authentication contexts and registered public keys.

Use Swagger UI for exact request/response models because it is generated from
the running FastAPI application.

## Related Docs

- [Server Architecture](../architecture/server-architecture.md)
- [Publisher Simulator](../tools/publisher-simulator.md)
