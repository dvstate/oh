# API Reference

The Odyssey Health Server provides a RESTful API for sensor data ingestion, health monitoring, alerts, and data management.

## Interactive Documentation (Auto-Generated)

The Odyssey Health Server uses **FastAPI**, which automatically generates comprehensive, interactive API documentation from the source code. This documentation is always up-to-date with the actual API implementation.

### How It Works

FastAPI reads the type hints, Pydantic models, and docstrings from the Python source code and generates:

- **OpenAPI 3.0 specification** - Industry-standard API schema
- **Swagger UI** - Interactive API explorer where you can test endpoints
- **ReDoc** - Clean, readable documentation with request/response examples

### Accessing the Documentation

When the server is running, access the documentation at:

| Interface        | URL                                | Description                                              |
| ---------------- | ---------------------------------- | -------------------------------------------------------- |
| **Swagger UI**   | http://localhost:8000/docs         | Interactive API explorer with "Try it out" functionality |
| **ReDoc**        | http://localhost:8000/redoc        | Clean, readable documentation with examples              |
| **OpenAPI JSON** | http://localhost:8000/openapi.json | Raw OpenAPI schema for code generation tools             |

> 💡 **Tip**: Use Swagger UI to test API calls directly in your browser. Click "Try it out" on any endpoint, fill in parameters, and execute the request.

### Starting the Server

```bash
# Development mode (with hot reload)
./scripts/start-all-dev.sh

# Or using Docker Compose directly
docker-compose up -d odyssey-server

# Then open http://localhost:8000/docs in your browser
```

---

## Authentication

Most API endpoints require JWT authentication. Tokens are passed via the `Authorization` header.

### Authentication Types

| Client Type | Header Format                           | Use Case                              |
| ----------- | --------------------------------------- | ------------------------------------- |
| Manager     | `Authorization: Bearer <manager-jwt>`   | Admin operations, viewing health data |
| Publisher   | `Authorization: Bearer <publisher-jwt>` | Publishing sensor data to the server  |

### Example Request with Authentication

```bash
curl -X GET "http://localhost:8000/health-checks" \
  -H "Authorization: Bearer eyJhbGciOiJSUzI1NiIs..."
```

---

## API Endpoints Quick Reference

### System (No Authentication Required)

| Method | Endpoint          | Description          |
| ------ | ----------------- | -------------------- |
| GET    | `/system/health`  | Server health status |
| GET    | `/system/version` | Version information  |

### Sensors (Publisher Authentication)

| Method | Endpoint         | Description              |
| ------ | ---------------- | ------------------------ |
| POST   | `/sensors`       | Ingest sensor data       |
| POST   | `/sensors/batch` | Batch ingest sensor data |

### Health Checks (Manager Authentication)

| Method | Endpoint                                        | Description                          |
| ------ | ----------------------------------------------- | ------------------------------------ |
| GET    | `/health-checks`                                | All health checks grouped by mission |
| GET    | `/health-checks/mission/{manager_id}/{user_id}` | Health checks for specific mission   |

### Alerts (Manager Authentication)

| Method | Endpoint                                                | Description               |
| ------ | ------------------------------------------------------- | ------------------------- |
| GET    | `/alerts/{manager_id}/{user_id}`                        | Active alerts for mission |
| POST   | `/alerts/{manager_id}/{user_id}/{alert_id}/acknowledge` | Acknowledge an alert      |

### Data Management (Manager Authentication)

| Method | Endpoint                                           | Description            |
| ------ | -------------------------------------------------- | ---------------------- |
| GET    | `/data-management/influxdb/status`                 | Database status        |
| GET    | `/data-management/influxdb/measurements`           | List measurements      |
| POST   | `/data-management/archives`                        | Create archive task    |
| GET    | `/data-management/archives/tasks`                  | List archive tasks     |
| GET    | `/data-management/archives/tasks/{task_id}`        | Get task status        |
| POST   | `/data-management/archives/tasks/{task_id}/cancel` | Cancel task            |
| GET    | `/data-management/archives`                        | List archives          |
| GET    | `/data-management/archives/{archive_id}`           | Get archive details    |
| GET    | `/data-management/archives/{archive_id}/download`  | Download archive       |
| DELETE | `/data-management/archives/{archive_id}`           | Delete archive         |
| POST   | `/data-management/influxdb/reset/request`          | Request reset token    |
| POST   | `/data-management/influxdb/reset/confirm`          | Confirm database reset |

### Admin (Manager/Bootstrap Authentication)

| Method | Endpoint            | Auth            | Description            |
| ------ | ------------------- | --------------- | ---------------------- |
| POST   | `/admin/bootstrap`  | Bootstrap Token | Register first manager |
| POST   | `/admin/managers`   | Manager         | Register new manager   |
| POST   | `/admin/publishers` | Manager         | Register publisher     |

> 📝 **Note**: For complete endpoint details including request/response schemas, see the interactive Swagger UI documentation at `http://localhost:8000/docs`.

---

## Response Format

All API responses follow a consistent format:

### Success Response

```json
{
  "success": true,
  "data": { ... },
  "message": "Optional message"
}
```

### Error Response

```json
{
  "success": false,
  "error": "Error type",
  "message": "Human-readable error message",
  "details": { ... }
}
```

### Common HTTP Status Codes

| Code | Meaning                                       |
| ---- | --------------------------------------------- |
| 200  | Success                                       |
| 201  | Created                                       |
| 400  | Bad Request - Invalid parameters              |
| 401  | Unauthorized - Missing/invalid authentication |
| 403  | Forbidden - Insufficient permissions          |
| 404  | Not Found                                     |
| 500  | Internal Server Error                         |

---

## WebSocket Endpoints

### Sensor Data Stream

- **URL**: `ws://localhost:8000/stream`
- **Auth**: Query parameter or header
- **Description**: Real-time sensor data stream

```javascript
const ws = new WebSocket("ws://localhost:8000/stream?token=<jwt>");
ws.onmessage = (event) => {
  const sensorData = JSON.parse(event.data);
  console.log(sensorData);
};
```

---

## Rate Limiting

Currently, no rate limiting is enforced. This may change in future versions.

---

## Versioning

The API does not currently use URL versioning. Breaking changes will be communicated through the CHANGELOG.
