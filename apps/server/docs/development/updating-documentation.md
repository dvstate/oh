# Updating Documentation

This guide explains how to maintain documentation for the Odyssey Health Server project.

## Documentation Overview

Documentation in this project consists of:

1. **Auto-generated API docs** - FastAPI generates interactive docs at `/docs` and `/redoc`
2. **Markdown documentation** - Manual docs in the `docs/` folder
3. **Code docstrings** - Python docstrings that feed into API docs

---

## When to Update Documentation

### Always Update When:

| Change Type              | Required Documentation                          |
| ------------------------ | ----------------------------------------------- |
| New API endpoint         | Docstrings + `docs/api/endpoints/`              |
| Change endpoint behavior | Docstrings + endpoint docs                      |
| New environment variable | `docs/deployment/environment-variables.md`      |
| New configuration option | `docs/getting-started/README.md` + env vars doc |
| Architecture change      | `docs/architecture/README.md`                   |
| New service/component    | Architecture docs                               |
| Breaking changes         | CHANGELOG.md + relevant docs                    |

---

## How to Document API Endpoints

### Step 1: Write Good Docstrings

FastAPI uses docstrings to generate API documentation. Write comprehensive docstrings:

````python
@router.post("/archives",
    summary="Create Archive Task",           # Short summary for list view
    tags=["data-management"]                 # Groups endpoints
)
async def create_archive(
    request: ArchiveRequest,
    current_manager: ManagerJWTPayload = Depends(verify_manager_jwt)
) -> DataManagementResponse:
    """
    Create a new database archive task.

    The archiving process runs in the background. Poll the status
    endpoint to track progress.

    ## Request Body

    - `archive_name`: Name for the archive file (required)
    - `compression`: Compression type - `gzip` or `zip` (default: gzip)
    - `include_measurements`: List of measurements (null for all)
    - `time_range`: Optional time filter with `start` and `stop`

    ## Response

    Returns a task ID that can be used to track progress:

    ```json
    {
        "success": true,
        "data": {
            "task_id": "archive-abc123",
            "status": "pending",
            "status_url": "/data-management/archives/tasks/archive-abc123"
        }
    }
    ```

    ## Errors

    - `401 Unauthorized`: Invalid or missing JWT token
    - `400 Bad Request`: Invalid request parameters
    """
````

### Step 2: Use Pydantic Models with Descriptions

```python
class ArchiveRequest(BaseModel):
    """Request model for creating an archive."""

    archive_name: str = Field(
        ...,
        min_length=1,
        max_length=100,
        description="Name for the archive file",
        example="backup_2026_04"
    )
    compression: CompressionType = Field(
        default=CompressionType.GZIP,
        description="Compression algorithm to use"
    )
```

### Step 3: Update Endpoint Documentation

After adding/modifying endpoints, update the corresponding file in `docs/api/endpoints/`:

````markdown
# Data Management API

## Create Archive

**POST** `/data-management/archives`

Creates a new database archive task...

### Request

| Field          | Type   | Required | Description          |
| -------------- | ------ | -------- | -------------------- |
| `archive_name` | string | Yes      | Name for the archive |
| `compression`  | string | No       | `gzip` or `zip`      |

### Example

```bash
curl -X POST http://localhost:8000/data-management/archives \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"archive_name": "backup_2026_04"}'
```
````

````

---

## Documenting Environment Variables

When adding new environment variables:

1. **Add to `config.py`** with a descriptive name and sensible default
2. **Update `docs/deployment/environment-variables.md`** with:
   - Variable name
   - Description
   - Default value
   - Example values
   - Which service uses it

Example:

```markdown
### ARCHIVE_PATH

- **Description**: Directory path for storing database archives
- **Default**: `/archives`
- **Used by**: odyssey-server
- **Example**: `/data/odyssey/archives`
````

---

## Documentation Style Guide

### General Guidelines

- Write in clear, concise language
- Use active voice ("Create an archive" not "An archive is created")
- Include examples for complex operations
- Keep paragraphs short (3-4 sentences max)

### Formatting

- Use `code blocks` for commands, paths, and variable names
- Use **bold** for emphasis and UI elements
- Use tables for structured reference data
- Use headers to organize content hierarchically

### Code Examples

Always include:

- Language identifier for syntax highlighting
- Comments for complex steps
- Realistic values (not "foo", "bar")

```python
# Good example
response = await client.post("/archives", json={
    "archive_name": "backup_2026_04_21",
    "compression": "gzip"
})

# Bad example
response = await client.post("/foo", json={"x": "y"})
```

### Diagrams

Use Mermaid for diagrams (GitLab renders them natively):

````markdown
```mermaid
flowchart LR
    A[Sensor Data] --> B[Odyssey Server]
    B --> C[Redis Queue]
    C --> D[Health Check Worker]
```
````

````

---

## Verification Checklist

Before committing documentation changes:

- [ ] Spelling and grammar checked
- [ ] All links work (relative paths are correct)
- [ ] Code examples are accurate and tested
- [ ] Tables render correctly
- [ ] Mermaid diagrams render (preview in GitLab)
- [ ] Version/date references are current

---

## Viewing Documentation Locally

### Markdown Preview

In VS Code, press `Ctrl+Shift+V` to preview Markdown files.

### API Documentation

Start the server and visit:
- http://localhost:8000/docs (Swagger UI)
- http://localhost:8000/redoc (ReDoc)

### Export OpenAPI Schema

To get the OpenAPI JSON for external tools:

```bash
curl http://localhost:8000/openapi.json > docs/api/openapi.json
````

---

## Questions?

If you're unsure about documentation requirements for a change, ask in your merge request or reach out to the team.
