# Odyssey Health Monorepo Migration Plan

Last updated: 2026-05-28

## Purpose

This document is the working plan for merging `odyssey-health-manager` and
`odyssey-health-server` into a new monorepo. The current local working
directory is `odyssey-health-system/`; earlier log entries may refer to the
initial planned directory name `odyssey-health/`.

The monorepo should make cross-project schema changes, integration testing,
developer setup, and release management easier while preserving independent
deployability for the manager and server.

This is a living document. As each phase is completed, update:

- The phase status in the Phase Tracker.
- The Progress Log.
- Any noteworthy comments, risks, or follow-up tasks discovered during that
  phase.

## Current Status

Status: Phase 2 filesystem migration and Phase 4/5 bootstrap work in progress

Application code has been copied into `apps/manager` and `apps/server` using a
filesystem copy. No Git history migration has been performed. Manager builds
and unit tests now pass from the copied location; server syntax compilation
passes. A root devcontainer and bootstrap scripts now exist for the monorepo;
server lint/test need to be re-run inside that Python 3.11 environment. Root
Compose files render and the full root Compose image build has passed; full
stack startup and runtime health checks have not been verified yet.

### Current Verification Snapshot

Last verified before workstation move:

- `pnpm install`
- `pnpm build`
- `pnpm lint`
- `pnpm test`
- `pnpm typecheck`
- `pnpm build:apps`
- `pnpm typecheck:apps`
- `pnpm manager:build`
- `pnpm manager:test`
- `pnpm server:build`
- `pnpm compose:config`
- `pnpm compose:config:test`
- `docker compose -f infra/compose/docker-compose.yml build`

Known unverified/blocking items:

- `pnpm server:install`, `pnpm server:lint`, and `pnpm server:test` need to run
  in the root devcontainer or another Python 3.10+ environment.
- `pnpm compose:up` and service health checks have not been run for the full
  monorepo stack.
- Manager integration/e2e tests have not been verified from the migrated path.
- Root default `build`, `lint`, `test`, and `typecheck` still target placeholder
  contracts/integration packages, not the full app set.

### Resume Checklist For A New Workstation

1. Open the monorepo root, currently `odyssey-health-system/`, in VS Code.
2. Rebuild/open the root devcontainer from `.devcontainer/devcontainer.json`.
3. Confirm Node and Python versions:
   - Node should satisfy `>=22.0.0`.
   - Python should satisfy `>=3.10`; the root devcontainer uses Python 3.11.
4. Run setup and baseline checks:
   - `pnpm install`
   - `pnpm server:install`
   - `pnpm server:build`
   - `pnpm server:lint`
   - `pnpm server:test`
   - `pnpm manager:build`
   - `pnpm manager:test`
   - `pnpm build:apps`
   - `pnpm typecheck:apps`
5. Render and then start the stack:
   - `pnpm compose:config`
   - `pnpm compose:config:test`
   - `pnpm compose:up`
6. After `pnpm compose:up`, verify service health:
   - Manager frontend: `http://localhost:6500`
   - Manager backend health: `http://localhost:6501/health` if exposed directly
     by the chosen compose profile, otherwise through manager nginx/API proxy.
   - Server health: `http://localhost:8000/system/health`
   - InfluxDB ping: `http://localhost:8087/ping`
7. Continue the plan from Phase 3 contracts and Phase 5 full orchestration.

### Recommended Remaining Work Order

1. Finish environment verification:
   - Run server install/lint/test inside the root devcontainer.
   - Run full stack `pnpm compose:up`.
   - Verify service health and manager-server connectivity.
2. Finish Phase 5 root orchestration:
   - Decide whether root default `build`, `lint`, `test`, and `typecheck`
     should include apps immediately or keep explicit app commands until CI is
     stable.
   - Finalize Turbo task dependencies and cache outputs.
3. Implement Phase 3 contracts:
   - Choose JSON Schema as the canonical contract format unless there is a
     strong reason to choose otherwise.
   - Extract the current manager/server shared payloads into
     `packages/contracts`.
   - Generate or adapt TypeScript and Python validation from those contracts.
4. Implement Phase 8 integration tests:
   - Use `infra/compose/docker-compose.test.yml` as the test environment.
   - Cover manager activation, server payload acceptance, health check flow,
     alert flow, and contract compatibility reporting.
5. Implement Phase 6 CI:
   - Add validate/test/build/integration/image/release stages.
   - Block image publishing on lint, tests, contracts, and integration checks.
6. Implement Phase 7 versioning/releases:
   - Wire Changesets to package/app versions and Docker image tags.
   - Define contract compatibility metadata for manager and server.
7. Execute Phase 9 cutover:
   - Choose cutover date, freeze old repos, migrate/close open work, update
     project settings and developer docs.
8. Execute Phase 10 cleanup:
   - Remove duplicated schemas, consolidate Python packaging/dependencies,
     remove import path hacks, and harden CI gates.

## Guiding Decisions

- Use `apps/manager` and `apps/server` for the two deployable application units.
- Use `packages/contracts` for shared, language-neutral API/domain contracts.
- Use `infra/compose` for Docker Compose orchestration.
- Use `infra/docker` for shared Docker support assets, not necessarily every
  app-specific Dockerfile.
- Use `pnpm workspaces` for monorepo workspace management.
- Use `Turborepo` for task orchestration and caching.
- Use `Changesets` for versioning, changelogs, and release intent.
- Use GitLab CI for CI/CD execution.
- Keep manager and server deployable as separate Docker images.
- Prefer contract-first changes for shared wire/data shapes.

## Target Directory Structure

```text
odyssey-health-system/
  apps/
    manager/
    server/
  packages/
    contracts/
  infra/
    compose/
    docker/
  tests/
    integration/
  scripts/
  docs/
  package.json
  pnpm-workspace.yaml
  turbo.json
  .changeset/
  .gitlab-ci.yml
  README.md
```

## Phase Tracker

| Phase | Status | Goal |
| --- | --- | --- |
| 0. Planning and decisions | Completed | Confirm structure, tooling, migration strategy, and risks |
| 1. Monorepo shell | Completed | Create workspace root, baseline tooling, docs, and empty directories |
| 2. Repository migration | In progress | Move manager and server into `apps/` using filesystem copy |
| 3. Contracts package | Not started | Establish canonical shared contracts and generated/local model strategy |
| 4. Developer environment | In progress | Build a single devcontainer and compose setup for full-stack development |
| 5. Build/test orchestration | In progress | Add Turbo tasks, workspace scripts, and dependency-aware commands |
| 6. CI pipeline | Not started | Add GitLab CI stages for validation, tests, integration, images, and release |
| 7. Versioning and releases | Not started | Configure Changesets, app versions, contract version, tags, and image tags |
| 8. Integration tests | Not started | Make cross-app tests first-class and runnable locally/CI |
| 9. Cutover | Not started | Switch active development to monorepo and freeze/archive old repos |
| 10. Post-migration cleanup | Not started | Remove temporary compatibility code and tighten quality gates |

## Phase 0: Planning and Decisions

Status: Completed

### Goals

- Confirm monorepo directory hierarchy.
- Confirm build and release orchestration tools.
- Decide how much Git history to preserve.
- Decide how contracts will be authored, generated, and consumed.
- Identify risks before moving code.

### Decisions Made

- The monorepo working directory is currently `odyssey-health-system/`. The
  original planned directory name was `odyssey-health/`.
- The manager will live at `apps/manager`.
- The server will live at `apps/server`.
- Shared contracts will live at `packages/contracts`.
- `pnpm workspaces`, `Turborepo`, `Changesets`, GitLab CI, Docker, and Docker
  Compose will be the default toolchain.
- Existing repo history will not be preserved in the monorepo migration. The
  old repos remain available as historical references.

### Open Decisions

- Whether contracts are initially hand-authored as JSON Schema or generated from
  the manager's current Zod schemas as the baseline.
- Whether generated Python/TypeScript contract artifacts are committed or built
  during install/CI.
- Whether the server should immediately get a `pyproject.toml` during migration
  or as a follow-up package cleanup.

### Recommended Default

Use a filesystem copy for the application migration and keep the old repos as
permanent history references.

## Phase 1: Monorepo Shell

Status: Completed

### Goals

Create a minimal working monorepo root before moving application code.

### Tasks

- [x] Create root `package.json`.
- [x] Create `pnpm-workspace.yaml`.
- [x] Create `turbo.json`.
- [x] Initialize `.changeset/config.json`.
- [x] Create `apps/`, `packages/`, `infra/`, `tests/`, `scripts/`, and `docs/`.
- [x] Add root `README.md` explaining repo layout and common commands.
- [x] Add root `.gitignore`.
- [x] Add root `.editorconfig`.
- [x] Run `pnpm install` once dependency/network access is intentionally allowed.
- [x] Verify baseline Turbo commands after install.
- [x] Add placeholder workspace packages for contracts and integration tests.
- [x] Add monorepo-local `.npmrc` for public npm registry resolution.
- [x] Add `packageManager` metadata required by Turbo workspace resolution.
- [x] Add `pnpm-lock.yaml`.

### Acceptance Criteria

- [x] `pnpm install` works at the repo root.
- [x] `pnpm turbo run lint` can run even if only placeholder packages exist.
- [x] Changesets config exists and workspace package metadata can be detected
  without invoking Git-inspecting Changesets commands.

### Notes

- Keep this phase small. Do not move application code yet.
- Changesets CLI commands that inspect repository state were not run because the
  user requested that no Git commands be issued without explicit permission.
- The local shell currently reports Node `v20.13.1`; the monorepo root requires
  Node `>=22.0.0` to match the manager project. pnpm emits a warning, but the
  Phase 1 placeholder checks pass.

## Phase 2: Repository Migration

Status: In progress

### Goals

Move the existing projects into the monorepo structure.

### Target Paths

```text
odyssey-health-manager/ -> odyssey-health-system/apps/manager/
odyssey-health-server/  -> odyssey-health-system/apps/server/
```

### Tasks

- [x] Choose migration method:
  - Filesystem copy; do not preserve Git history in the monorepo.
- [x] Move manager into `apps/manager`.
- [x] Move server into `apps/server`.
- [x] Add minimal package metadata for `apps/server` so Changesets and Turbo can
  address it as a workspace package.
- [x] Rename manager workspace package to `@odyssey/manager`.
- [x] Verify copied package metadata parses.
- [x] Run server Python syntax compilation from `apps/server`.
- [x] Convert manager nested workspace package names and local dependencies for
  root pnpm workspace installation.
- [x] Fix copied manager build issues caused by pnpm's dependency layout.
- [x] Keep manager build and unit test scripts working in place.
- [ ] Keep server lint/test scripts working in the monorepo environment.
- [ ] Fix path assumptions broken by the move.
- [ ] Update documentation references to old root paths.
- [x] Remove generated/temp artifacts created during verification.

### Acceptance Criteria

- [x] Manager aggregate build passes from `apps/manager`.
- [x] Manager unit tests pass from `apps/manager`.
- [ ] Manager integration and e2e tests pass from `apps/manager`.
- [x] Server syntax compilation passes from `apps/server`.
- [ ] Server lint and pytest pass from `apps/server`.
- [x] Root compose image builds pass or have documented follow-up fixes.
- [x] No unrelated generated files are introduced.

### Notes

- Do not combine this phase with major refactors.
- The first priority is behavior-preserving relocation.
- Root monorepo commands are temporarily scoped to `@odyssey/contracts` and
  `@odyssey/integration-tests` until Phase 5 converts manager/server scripts
  into proper monorepo tasks.
- Server Python lint/test verification is currently blocked in the host shell by
  missing `ruff` and `pytest`. The provided server devcontainer currently mounts
  the original server repo, not this new monorepo copy.

## Phase 3: Contracts Package

Status: Not started

### Goals

Create a single canonical home for shared wire/data schemas.

### Proposed Structure

```text
packages/contracts/
  schemas/
    health-check.schema.json
    active-mission.schema.json
    publisher.schema.json
    alert-rule.schema.json
    sensor-data.schema.json
    websocket-message.schema.json
  examples/
    valid/
    invalid/
  generated/
    typescript/
    python/
  package.json
  README.md
```

### Tasks

- Choose canonical schema format. Recommended: JSON Schema.
- Establish schema naming and versioning conventions.
- Extract current manager shared schemas as the initial baseline.
- Add examples for valid and invalid payloads.
- Generate TypeScript types and validators or provide Zod wrappers.
- Generate Python models or provide Pydantic-compatible validation.
- Add contract tests that run against both generated outputs.
- Update manager to consume the contract package.
- Update server to consume the contract package.
- Remove duplicated schema rules from local app code where safe.

### Acceptance Criteria

- Manager and server agree on health check, mission, publisher, alert, sensor,
  and websocket payload shapes.
- Schema drift is caught in CI.
- Any contract-breaking change requires an explicit Changeset major bump for
  `@odyssey/contracts`.

### Notes

- Keep runtime business logic out of `packages/contracts`.
- Contracts define JSON shapes and compatibility rules, not UI behavior or
  server processing logic.

## Phase 4: Developer Environment

Status: In progress

### Goals

Provide one reliable local development environment for the full system.

### Tasks

- [x] Create root `.devcontainer/devcontainer.json`.
- [ ] Decide whether app-specific devcontainers remain or are removed.
- [x] Create `infra/compose/docker-compose.yml` for core services.
- [x] Create `infra/compose/docker-compose.dev.yml` for local development.
- [x] Create `infra/compose/docker-compose.test.yml` for integration tests.
- Add root scripts for common setup and startup:
  - [ ] `pnpm dev`
  - [x] `pnpm dev:manager`
  - [x] `pnpm dev:server`
  - [x] `pnpm bootstrap:devcontainer`
  - [x] `pnpm server:install`
  - [x] `pnpm compose:up`
  - [x] `pnpm compose:down`
  - [x] `pnpm compose:config`
  - [x] `pnpm compose:config:test`
- [x] Add post-create bootstrap for pnpm and server Python dependencies.
- [x] Document initial ports, bootstrapping steps, and root compose commands.

### Acceptance Criteria

- A new developer can clone the monorepo, open the devcontainer, install
  dependencies, and run the full local stack.
- Manager can talk to server locally.
- Redis and InfluxDB are available through compose.

### Notes

- Avoid hiding too much behavior in devcontainer hooks. Prefer explicit scripts
  when the setup step is operationally important.
- The root devcontainer uses Python 3.11 because current server test tooling
  requires Python 3.10 or newer.
- The root compose files render successfully and the full root compose image
  build has passed. Container startup and runtime health checks still need a
  separate verification pass.

## Phase 5: Build and Test Orchestration

Status: In progress

### Goals

Make build, lint, test, typecheck, and contract generation consistent from the
repo root.

### Tasks

- Add root scripts:
  - [x] `pnpm lint`
  - [x] `pnpm test`
  - [x] `pnpm build`
  - [x] `pnpm typecheck`
  - [x] `pnpm contracts:build`
  - [x] `pnpm integration:test`
  - [x] `pnpm build:apps`
  - [x] `pnpm typecheck:apps`
  - [x] `pnpm manager:build`
  - [x] `pnpm manager:test`
  - [x] `pnpm server:build`
  - [x] `pnpm server:lint`
  - [x] `pnpm server:test`
- [x] Configure initial `turbo.json` task dependencies.
- [ ] Ensure contracts build before manager/server tasks that consume them.
- [x] Add package-level scripts in manager, server, and contracts.
- [ ] Decide final cache outputs for all app and contract tasks.

### Acceptance Criteria

- `pnpm turbo run lint test build` works from the root.
- `pnpm turbo run test --filter=@odyssey/server` runs only server tests and
  required dependencies.
- `pnpm turbo run build --filter=@odyssey/manager` builds manager after
  contracts.

### Notes

- Keep Python commands invoked through package scripts, for example:
  `python -m pytest`, `python -m ruff`.
- Root default `build`, `lint`, `test`, and `typecheck` remain scoped to
  placeholder contracts/integration packages until the devcontainer and Python
  environment are verified end-to-end.

## Phase 6: CI Pipeline

Status: Not started

### Goals

Replace separate project pipelines with a monorepo-aware GitLab pipeline.

### Proposed Stages

```text
validate
test
integration
build
release
deploy
```

### Tasks

- Add root `.gitlab-ci.yml`.
- Add dependency installation/cache strategy.
- Add path-aware jobs where useful:
  - Manager lint/typecheck/test/build.
  - Server lint/test/build.
  - Contracts build/check.
  - Integration tests when manager/server/contracts change.
- Add Docker image build jobs for manager and server.
- Add image push jobs.
- Add release jobs driven by Changesets/tags.

### Acceptance Criteria

- Merge requests run relevant unit and contract checks.
- Main branch runs full validation.
- Image publishing happens only after tests pass.
- Integration failures block release.

### Notes

- Start with correctness before optimizing for path-filter speed.

## Phase 7: Versioning and Releases

Status: Not started

### Goals

Allow manager, server, and contracts to version independently while keeping
compatibility explicit.

### Package Names

```text
@odyssey/manager
@odyssey/server
@odyssey/contracts
```

### Tasks

- Configure Changesets.
- Decide tag format. Recommended:
  - `@odyssey/manager@x.y.z`
  - `@odyssey/server@x.y.z`
  - `@odyssey/contracts@x.y.z`
- Add package-level changelogs.
- Add version sync for server:
  - `apps/server/package.json`
  - `apps/server/VERSION`
  - server `/system/version` response
  - Docker image tag
- Add version sync for manager if needed.
- Add compatibility metadata:
  - manager supported contract range
  - server supported contract range
  - server reported contract version/range

### Acceptance Criteria

- A contract-only change can release `@odyssey/contracts`.
- A manager-only change can release the manager without a server release.
- A server-only change can release the server without a manager release.
- Contract-breaking changes are visible through major version bumps.

### Notes

- Avoid two independent release tools deciding versions. Changesets should be
  the version intent source.

## Phase 8: Integration Tests

Status: Not started

### Goals

Make manager-server compatibility testable from the monorepo.

### Tasks

- Create `tests/integration`.
- Define test environment using `infra/compose/docker-compose.test.yml`.
- Add test data fixtures for managers, missions, health checks, publishers, and
  alerts.
- Add tests for:
  - Manager activates mission against server.
  - Server accepts manager-generated mission payload.
  - Health checks are evaluated from sensor data.
  - Alerts flow through expected APIs/WebSockets.
  - Contract version compatibility is reported.
- Add CI integration job.

### Acceptance Criteria

- Integration tests can run locally from one command.
- Integration tests run in CI before release.
- Integration failures identify which app or contract boundary broke.

### Notes

- Keep integration tests focused on critical workflows. Do not duplicate every
  unit test at the full-stack level.

## Phase 9: Cutover

Status: Not started

### Goals

Move active development from the old repos to the monorepo.

### Tasks

- Choose a cutover date.
- Freeze merges to old repos.
- Ensure all important open branches/PRs are migrated or closed.
- Update GitLab project settings.
- Update developer documentation.
- Update deployment scripts and CI references.
- Archive old repos or mark them read-only.
- Communicate new clone/build/test instructions.

### Acceptance Criteria

- New work lands only in the monorepo.
- Old repos clearly point to the monorepo.
- CI/CD for the monorepo is the authoritative pipeline.

### Notes

- Leave old repos accessible for history and emergency reference.

## Phase 10: Post-Migration Cleanup

Status: Not started

### Goals

Tighten quality and remove migration leftovers.

### Tasks

- Remove duplicated contracts from manager/server.
- Remove `sys.path.append` import hacks from the server.
- Add `pyproject.toml` for server packaging if not already done.
- Consolidate Python dependency management.
- Replace broad Redis `KEYS` usages where operationally important.
- Upgrade Pydantic v1-style validators to Pydantic v2 style.
- Harden CI quality gates over time.
- Document release and rollback process.

### Acceptance Criteria

- Contract schemas are single-sourced.
- Server imports work through normal package installation.
- CI is stable and not overly slow.
- Developer setup documentation matches reality.

## Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Large migration PR is hard to review | Bugs or missed files | Use small phased PRs, starting with shell and relocation |
| Git history migration gets messy | Lost context or confusing history | Prefer subtree; fall back to preserving old repos as history |
| Contracts become too abstract | Slower feature work | Start with only real wire schemas currently shared |
| CI becomes slow | Developer friction | Add path filters and Turbo cache after baseline correctness |
| Manager/server become tightly coupled | Harder independent releases | Keep deployable apps separate and enforce contracts as boundary |
| Generated code churn is noisy | Review fatigue | Decide whether generated artifacts are committed and document why |
| Python packaging refactor expands scope | Migration delay | Do packaging cleanup after relocation unless needed earlier |

## Progress Log

### 2026-05-26

- Created `odyssey-health/` directory.
- Created this migration plan document.
- Confirmed agreed hierarchy:
  - `apps/manager`
  - `apps/server`
  - `packages/contracts`
  - `infra/compose`
  - `infra/docker`
- Confirmed intended orchestration tooling:
  - pnpm workspaces
  - Turborepo
  - Changesets
  - GitLab CI
  - Docker/Compose

### 2026-05-26

- Phase updated: 1. Monorepo shell
- Status changed from `Not started` to `In progress`
- Completed:
  - Added root `package.json` with pnpm/Turbo/Changesets scripts.
  - Added `pnpm-workspace.yaml`.
  - Added `turbo.json`.
  - Added `.changeset/config.json`.
  - Added root `.gitignore`.
  - Added root `.editorconfig`.
  - Added root `README.md`.
  - Created the directory skeleton for `apps`, `packages`, `infra`, `tests`,
    `scripts`, and `docs`.
- Noteworthy comments:
  - No application code has been moved.
  - No Git commands were run.
  - `pnpm install` and Turbo command verification remain pending until dependency
    installation is intentionally performed.
- Follow-ups:
  - Add placeholder workspace packages if Turbo/Changesets need them before the
    app migration.
  - Decide whether to run dependency installation now or wait until after the
    manager/server code is migrated.

### 2026-05-26

- Phase updated: 1. Monorepo shell
- Status changed from `In progress` to `Completed`
- Completed:
  - Added placeholder workspace packages:
    - `@odyssey/contracts`
    - `@odyssey/integration-tests`
  - Added placeholder scripts for build, lint, test, typecheck, contract check,
    integration test, and clean.
  - Added `.npmrc` with public npm registry resolution for unscoped packages.
  - Added root `packageManager` metadata for Turbo.
  - Ran `pnpm install`, which created `pnpm-lock.yaml`.
  - Verified root commands:
    - `pnpm lint`
    - `pnpm test`
    - `pnpm build`
    - `pnpm typecheck`
    - `pnpm contracts:check`
    - `pnpm integration:test`
    - `pnpm clean`
- Noteworthy comments:
  - The first `pnpm install` attempt failed because the local npm configuration
    attempted to fetch public packages from Grayhill CodeArtifact and received a
    401. The monorepo-local `.npmrc` resolved public package installation.
  - pnpm warns that the current shell is using Node `v20.13.1` while the
    monorepo requests Node `>=22.0.0`. This should be corrected in the
    devcontainer/runtime setup rather than weakening the monorepo requirement.
  - No application code has been moved.
  - No Git commands were run.
  - Changesets commands that may inspect Git state were intentionally not run.
- Follow-ups:
  - Begin Phase 2 by choosing the migration method for preserving or not
    preserving source repo history.
  - Replace placeholder package scripts as real contracts and integration tests
    are introduced.

### 2026-05-26

- Phase updated: 2. Repository migration
- Status changed from `Not started` to `In progress`
- Completed:
  - Copied `odyssey-health-manager` into `apps/manager` using filesystem copy.
  - Copied `odyssey-health-server` into `apps/server` using filesystem copy.
  - Excluded obvious local/generated artifacts during copy, including `.git`,
    `node_modules`, coverage output, logs, keys, Python caches, and devcontainer
    lock files.
  - Added `apps/server/package.json` as `@odyssey/server`.
  - Renamed the manager root package to `@odyssey/manager`.
  - Updated root scripts to keep baseline Turbo checks scoped to placeholder
    packages until app scripts are migrated intentionally.
  - Ran `pnpm install` after the app copy.
  - Verified workspace package detection with `pnpm list --depth -1 --recursive`.
  - Verified copied package metadata parses.
  - Ran `pnpm --dir apps/server build` after adjusting the server wrapper to use
    `python3` and a local bytecode cache.
  - Re-ran root placeholder checks:
    - `pnpm lint`
    - `pnpm test`
    - `pnpm build`
    - `pnpm typecheck`
- Noteworthy comments:
  - No Git commands were run.
  - The server build wrapper uses `PYTHONPYCACHEPREFIX=.pycache` so macOS Python
    does not try to write bytecode under a sandbox-blocked user cache path.
  - `apps/server/tests/.venv` exists after the filesystem copy. It is ignored,
    but should be deleted with explicit approval.
  - Full manager/server build and test orchestration is not complete yet; that
    remains part of Phase 2 and Phase 5.
- Follow-ups:
  - Remove copied `apps/server/tests/.venv` after approval.
  - Decide whether to keep manager's nested npm workspace temporarily or convert
    it directly into root pnpm workspace packages.
  - Run manager app build/test once dependency layout is settled.
  - Run server pytest once Python dependencies/devcontainer support is in place
    for the monorepo path.

### 2026-05-26

- Phase updated: 2. Repository migration
- Status remains `In progress`
- Completed:
  - Converted copied manager packages into root pnpm workspace packages:
    - `@odyssey/manager`
    - `@odyssey/manager-backend`
    - `@odyssey/manager-frontend`
    - `@odyssey/shared`
  - Replaced manager `file:` references to shared code with `workspace:*`.
  - Aligned backend Express type packages with the Express 4 runtime.
  - Fixed the copied manager backend build error by adding an explicit Express
    `Router` annotation in `apps/manager/services/backend/src/domains/ssh/ssh.routes.ts`.
  - Updated the manager frontend build-info generator to use CI/environment
    metadata or `0.0.0-nogit` when no `.git` metadata exists in the copied
    filesystem tree.
  - Verified:
    - `pnpm --dir apps/manager/services/backend type-check`
    - `pnpm --dir apps/manager build`
    - `pnpm --dir apps/manager test:unit`
    - `pnpm --dir apps/server build`
    - `pnpm build`
    - `pnpm lint`
    - `pnpm test`
    - `pnpm typecheck`
  - Removed generated/temp artifacts created during verification, including
    build output, coverage output, Turbo caches, Python bytecode caches, and
    frontend generated build-info output.
  - Removed the copied `apps/server/tests/.venv` directory after explicit
    approval to delete generated/temporary/ignored files in the new project.
- Noteworthy comments:
  - The current shell still uses Node `v20.13.1`, so pnpm continues to warn
    because manager/root packages require Node `>=22.0.0`.
  - Server lint and tests do not run in the host shell yet because `ruff` and
    `pytest` are not installed there.
  - The provided server devcontainer mounts `/workspaces/odyssey-health-server`,
    not the new `/Users/david/repos/hii/odyssey-health` monorepo copy, so it
    cannot currently verify server lint/test for the migrated path.
  - During an initial frontend build verification, the copied
    `generate-build-info.js` script attempted to call Git for commit/version
    metadata. The script has been patched so a filesystem-copy monorepo without
    `.git` metadata no longer attempts those commands.
- Follow-ups:
  - Add a monorepo devcontainer/post-create setup that installs Node and Python
    dependencies for the root workspace.
  - Re-run server lint and pytest after the monorepo Python environment exists.
  - Decide whether to include manager integration/e2e tests in Phase 2 or defer
    them to Phase 8 once shared compose orchestration exists.
  - Move root Turbo scripts from placeholder-only checks to app-aware
    orchestration in Phase 5.

### 2026-05-26

- Phase updated: 4. Developer environment; 5. Build and Test Orchestration
- Status changed from `Not started` to `In progress` for Phases 4 and 5
- Completed:
  - Added root `.devcontainer/devcontainer.json` for the monorepo with Node 22,
    Python 3.11, Docker-outside-of-Docker support, forwarded manager/server
    ports, and a post-create bootstrap command.
  - Added `scripts/bootstrap-devcontainer.sh` to install pnpm dependencies,
    install server Python dependencies, and build the manager shared package.
  - Added `scripts/install-server-python-deps.sh`, which creates
    `apps/server/.venv` and installs the aggregated server development
    requirements.
  - Added `apps/server/requirements-dev.txt` as a temporary aggregation of the
    server's current per-service requirements files.
  - Added `scripts/server-python.sh` and updated `@odyssey/server` package
    scripts so server build/lint/test prefer `apps/server/.venv` when it exists.
  - Added migration-stage root commands:
    - `pnpm build:apps`
    - `pnpm typecheck:apps`
    - `pnpm manager:build`
    - `pnpm manager:test`
    - `pnpm server:build`
    - `pnpm server:install`
    - `pnpm server:lint`
    - `pnpm server:test`
  - Added a manager root `typecheck` script for Turbo participation.
  - Updated Turbo build outputs for nested manager build artifacts.
  - Fixed copied manager app-level `.devcontainer/devcontainer.json` JSON syntax.
  - Updated root `README.md` with migrated layout, devcontainer notes, and
    migration-stage commands.
- Verified:
  - Devcontainer JSON files parse.
  - Shell bootstrap scripts pass syntax checks.
  - `pnpm server:build`
  - `pnpm build:apps`
  - `pnpm typecheck:apps`
  - `pnpm manager:test`
- Noteworthy comments:
  - `pnpm server:install` now fails early on the host with a clear Python
    version message because this shell has Python 3.9 and the server test
    tooling requires Python 3.10 or newer.
  - The root devcontainer uses Python 3.11, so server install/lint/test should be
    verified after opening or rebuilding that container.
  - Generated verification artifacts were cleaned after the checks.
- Follow-ups:
  - Reopen/rebuild the root monorepo devcontainer and run:
    - `pnpm server:install`
    - `pnpm server:lint`
    - `pnpm server:test`
    - `pnpm test:apps`
  - Create `infra/compose` files and root compose scripts.
  - Decide whether to remove or retain app-specific devcontainer definitions.

### 2026-05-26

- Phase updated: 4. Developer Environment
- Status remains `In progress`
- Completed:
  - Added root compose files:
    - `infra/compose/docker-compose.yml`
    - `infra/compose/docker-compose.dev.yml`
    - `infra/compose/docker-compose.test.yml`
  - Added root compose scripts:
    - `pnpm compose:config`
    - `pnpm compose:config:test`
    - `pnpm compose:up`
    - `pnpm compose:down`
    - `pnpm compose:ps`
    - `pnpm compose:logs`
  - Updated root `README.md` with initial compose command documentation.
  - Updated `apps/server/services/odyssey-server/Dockerfile` so it no longer
    requires `.git` in the Docker build context and can fall back to
    `0.0.0-nogit` through the existing version script.
- Verified:
  - `pnpm compose:config`
  - `pnpm compose:config:test`
- Noteworthy comments:
  - The root compose files now use explicit service names to avoid collisions
    between server Redis and manager Redis.
  - The server compose build contexts now point to `apps/server`, matching the
    current server Dockerfile `COPY` paths.
  - The test compose override resets Redis and InfluxDB host port publishing so
    the test stack is less likely to collide with a local development stack.
  - Manager Dockerfiles still assume the old npm/package-lock workspace layout.
    Since the migrated monorepo now uses pnpm workspaces, image build
    verification should be handled in a dedicated Dockerfile modernization pass.
- Follow-ups:
  - Convert manager Dockerfiles to pnpm-aware monorepo builds or add
    monorepo-specific Dockerfiles under `infra/docker`.
  - Run root compose image builds after Dockerfile modernization.
  - Decide whether app-level compose files should stay as compatibility
    references or be removed after root compose is validated.

### 2026-05-26

- Phase updated: 4. Developer Environment
- Status remains `In progress`
- Completed:
  - Added pnpm-aware monorepo Dockerfiles for manager images under
    `infra/docker`:
    - `manager-backend.Dockerfile`
    - `manager-nginx.Dockerfile`
  - Updated root compose to use the new manager Dockerfiles while leaving the
    copied app-level Dockerfiles intact as compatibility references.
  - Adjusted manager backend key volume/env paths to match the new monorepo
    runtime path inside the container.
  - Fixed the manager backend Docker build by forcing a fresh TypeScript emit
    after copying source into the Docker builder stage.
  - Verified the main server Dockerfile still builds after removing its hard
    dependency on `.git` in the build context.
- Verified:
  - `docker compose -f infra/compose/docker-compose.yml build manager-backend`
  - `docker compose -f infra/compose/docker-compose.yml build manager-nginx`
  - `docker compose -f infra/compose/docker-compose.yml build odyssey-server`
  - `docker compose -f infra/compose/docker-compose.yml build`
  - `pnpm compose:config`
  - `pnpm compose:config:test`
- Noteworthy comments:
  - Full root compose image build now passes for manager backend, manager nginx,
    manager Redis, odyssey server, health-check worker, influx publisher, and
    system health monitor.
  - The build emits non-fatal Dockerfile casing warnings from copied server
    Dockerfiles that use `FROM ... as ...`; those can be cleaned up later.
  - The manager frontend Docker build currently reports Astro telemetry text on
    first build. Consider disabling telemetry in Docker builds if CI log noise
    matters.
- Follow-ups:
  - Run `pnpm compose:up` and verify service health once the user is ready to
    start the full local stack.
  - Decide whether copied app-level Dockerfiles should be modernized, retained
    only for old repo compatibility, or removed after cutover.
  - Add CI jobs that use root compose image builds before publishing images.

## Update Template

Use this template when completing or materially changing a phase:

```markdown
### YYYY-MM-DD

- Phase updated: <phase number/name>
- Status changed from `<old>` to `<new>`
- Completed:
  - <item>
- Noteworthy comments:
  - <comment>
- Follow-ups:
  - <item>
```
