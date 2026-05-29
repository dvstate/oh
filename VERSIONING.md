# Odyssey Health Versioning

Odyssey Health uses Changesets for release intent and SemVer package version
updates.

CI publishing is not required for local testing, but version policy is now
defined so package versions, changelogs, and Docker image tags can be generated
consistently when release automation is added.

## Versioned Units

Release-versioned packages:

- `@odyssey/manager`
- `@odyssey/manager-backend`
- `@odyssey/manager-frontend`
- `@odyssey/shared`
- `@odyssey/server`
- `@odyssey/contracts`

Tooling-only packages:

- root `odyssey-health`
- `@odyssey/integration-tests`

The manager packages are configured as a fixed Changesets group. Any release
change to one manager package versions all manager package manifests together.
This keeps the manager backend image, manager nginx/frontend image, and
manager-local shared package on a single app version.

`@odyssey/server` versions the deployable server application and its Python
services. `@odyssey/contracts` versions shared cross-boundary contracts
independently.

## Creating Release Intent

Add a changeset when a user-facing app behavior, shared contract, deployable
image, or public package boundary changes:

```bash
pnpm changeset
```

Then apply pending version updates:

```bash
pnpm version-packages
```

Changesets will update package versions and changelog files. Private packages
are still versioned and tagged locally; they are not published to npm unless the
release policy changes.

## Docker Image Tag Mapping

Use the package version as the release Docker tag:

```text
odyssey-health-manager-backend:<@odyssey/manager version>
odyssey-health-manager-nginx:<@odyssey/manager version>
odyssey-health-odyssey-server:<@odyssey/server version>
odyssey-health-health-check-worker:<@odyssey/server version>
odyssey-health-influx-publisher:<@odyssey/server version>
odyssey-health-system-health-monitor:<@odyssey/server version>
```

Local development may continue using Compose-built `latest` images. Release
automation should push both the version tag and `latest` only after validation
passes.

## Checks

Show current package and image versions:

```bash
pnpm version:info
```

Validate package names, SemVer strings, and manager fixed-version alignment:

```bash
pnpm version:check
```
