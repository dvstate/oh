# Devcontainer

The root devcontainer is the recommended development environment. It provides a
consistent Node, pnpm, Python, Docker, and Playwright setup.

## Location

```text
.devcontainer/devcontainer.json
scripts/bootstrap-devcontainer.sh
```

## What Bootstrap Does

The bootstrap script:

- Installs pnpm workspace dependencies.
- Creates/updates the server Python virtual environment.
- Installs server development/test dependencies.
- Builds Manager shared packages needed by local tasks.
- Installs Playwright Chromium and OS dependencies for browser tests.

pnpm may still require explicit build-script approval for native Node packages
after bootstrap. If `pnpm install` reports ignored build scripts, run
`pnpm approve-builds` in the devcontainer and rebuild affected packages such as
`bcrypt`.

## Environment

The devcontainer sets:

- `OH_REPO_ROOT` for host-visible Docker Compose path mapping.
- `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` because browser installation is handled
  by bootstrap.

## Running Commands Outside the Devcontainer

If using a host shell, prefer a wrapper that executes commands inside the
running devcontainer. This keeps tools, Python dependencies, Node versions, and
Docker access consistent without adding editor or agent-specific files to the
repository.

## Related Docs

- [Getting Started](./getting-started.md)
- [Commands](./commands.md)
- [Testing](./testing.md)
