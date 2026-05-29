# Manager Overview

Odyssey Health Manager is the browser application for configuring missions,
selecting the active mission, viewing health state, and administering the local
Manager environment.

## What Manager Does

Manager provides:

- Mission creation, import, editing, and validation.
- Active mission selection and activation controls.
- Rules-based health-check configuration.
- Health dashboards and status views.
- Alert visibility.
- User, settings, and server administration.
- Debug tools such as sensor tail and SSH terminal views when enabled.

Manager is not the primary receiver of publisher sensor data. Publishers send
data to Odyssey Server. Manager displays configuration and status derived from
missions, server responses, and runtime health data.

## Main Areas

| Area           | Purpose                                                          |
| -------------- | ---------------------------------------------------------------- |
| Home           | Entry point and authenticated landing experience.                |
| Missions       | Create, import, edit, validate, and inspect mission definitions. |
| Active Mission | Select and monitor the mission currently in use.                 |
| Alerts         | Review alert state and operational issues.                       |
| Settings       | Configure Manager behavior and health-check repositories.        |
| Admin          | Manage users, server configuration, and administrative tools.    |
| Tools          | Access focused operational/debugging tools.                      |

## Sign-In

Local development environments provide default dev/test credentials through
tracked development configuration. Production or shared environments must use
environment-specific credentials and secret management.

See [Configuration](../operator/configuration.md) for details on environment
files and credential expectations.

## Related Docs

- [Missions](./missions.md)
- [Active Mission](./active-mission.md)
- [Health Checks](./health-checks.md)
- [Admin and Settings](./admin.md)
