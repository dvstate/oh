# Contributing to Odyssey Health Server

Thank you for your interest in contributing to the Odyssey Health Server project! This guide will help you get started with development and ensure your contributions meet our standards.

## Table of Contents

- [Getting Started](#getting-started)
- [Development Workflow](#development-workflow)
- [Code Standards](#code-standards)
- [Documentation Requirements](#documentation-requirements)
- [Testing Requirements](#testing-requirements)
- [Merge Request Process](#merge-request-process)

---

## Getting Started

### Prerequisites

- Docker and Docker Compose
- Python 3.11+
- VS Code with Dev Containers extension (recommended)

### Setup

1. Clone the repository:

   ```bash
   git clone git@ccoe-gitlab.hii-tsd.com:uxs-dev-group/odyssey/Health/odyssey-health.git
   cd odyssey-health
   ```

2. Open in VS Code Dev Container (recommended):

   ```bash
   code .
   # Then: Ctrl+Shift+P > "Dev Containers: Reopen in Container"
   ```

3. Start the development environment:
   ```bash
   ./scripts/start-all-dev.sh
   ```

See [Development Setup](docs/development/local-setup.md) for detailed instructions.

---

## Development Workflow

### Branch Naming

Use descriptive branch names with prefixes:

- `feature/` - New features (e.g., `feature/data-management-api`)
- `fix/` - Bug fixes (e.g., `fix/archive-download-timeout`)
- `docs/` - Documentation changes (e.g., `docs/api-authentication-guide`)
- `refactor/` - Code refactoring (e.g., `refactor/health-check-engine`)

### Commit Messages

Write clear, descriptive commit messages:

```
type(scope): Brief description

Longer explanation if needed. Explain what and why, not how.

Refs: #issue-number
```

Types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`

Examples:

- `feat(api): Add data management archive endpoints`
- `fix(alerts): Correct state transition timing`
- `docs(api): Document JWT authentication flow`

---

## Code Standards

### Python Style

- Follow PEP 8 style guidelines
- Use type hints for function parameters and return values
- Maximum line length: 100 characters
- Use descriptive variable and function names

### API Endpoints

When creating new API endpoints:

1. **Add proper docstrings** - These become API documentation:

   ```python
   @router.post("/archives")
   async def create_archive(
       request: ArchiveRequest
   ) -> DataManagementResponse:
       """
       Create a new database archive task.

       The archiving process runs in the background. Use the returned
       task_id to check progress via GET /archives/tasks/{task_id}.

       **Request Body:**
       - `archive_name`: Name for the archive file
       - `compression`: Compression type (gzip or zip)
       """
   ```

2. **Use Pydantic models** for request/response validation

3. **Include proper error handling** with meaningful error codes

4. **Add authentication** where required (usually `verify_manager_jwt`)

### File Organization

```
services/odyssey-server/app/api/{feature}/
├── __init__.py          # Module exports
├── router.py            # FastAPI router with endpoints
├── service.py           # Business logic
└── models.py            # Pydantic models (if feature-specific)
```

---

## Documentation Requirements

### When to Update Documentation

You **must** update documentation when:

- ✅ Adding new API endpoints
- ✅ Changing existing endpoint behavior
- ✅ Adding new configuration options
- ✅ Modifying environment variables
- ✅ Changing system architecture

### What to Update

| Change Type         | Documentation to Update                         |
| ------------------- | ----------------------------------------------- |
| New API endpoint    | Endpoint docstrings + `docs/api/endpoints/*.md` |
| New env variable    | `docs/deployment/environment-variables.md`      |
| Architecture change | `docs/architecture/README.md`                   |
| New feature         | Relevant guide in `docs/guides/`                |

### Documentation Style

- Use clear, concise language
- Include code examples where helpful
- Add tables for reference data
- Use Mermaid diagrams for flows (GitLab renders them)

See [Updating Documentation](docs/development/updating-documentation.md) for detailed guidelines.

---

## Testing Requirements

### Running Tests

```bash
# Run all tests
pytest tests/

# Run specific test file
pytest tests/alerts/test_alert_engine.py

# Run with coverage
pytest tests/ --cov=shared --cov=services
```

### Test Requirements

- All new features must include tests
- Bug fixes should include regression tests
- Maintain existing test coverage (don't decrease it)

---

## Merge Request Process

### Before Submitting

- [ ] Code follows style guidelines
- [ ] All tests pass locally
- [ ] New features have tests
- [ ] Documentation is updated (if applicable)
- [ ] Commit messages are clear and descriptive
- [ ] Branch is rebased on latest `main`

### MR Description Template

```markdown
## Summary

Brief description of changes

## Changes

- List of specific changes made

## Testing

How the changes were tested

## Documentation

- [ ] API docstrings updated
- [ ] Endpoint docs updated (if new/changed endpoints)
- [ ] Environment variable docs updated (if applicable)
- [ ] Architecture docs updated (if applicable)

## Related Issues

Closes #issue-number
```

### Review Process

1. Submit MR with completed checklist
2. Request review from team member
3. Address review feedback
4. Squash commits if requested
5. Merge after approval

---

## Questions?

- Check existing documentation in `docs/`
- Ask in the team chat channel
- Create an issue for larger questions

Thank you for contributing! 🎉
