# Admin and Settings

Manager admin and settings pages expose configuration and operational controls
for users with the required permissions.

## Admin Area

The Admin area can include:

- User management.
- Server management.
- Manager configuration.
- Redis/debug inspection tools.
- Security-related settings.

The exact controls available depend on environment and permission level.

## Settings Area

The Settings area is used for Manager behavior and reusable configuration, such
as health-check repository settings and import/export workflows.

## Credentials

Development and test environments include default credentials for local use.
Production or shared environments must use environment-specific credentials and
secret management.

See [Configuration](../operator/configuration.md) for details.

## Safety Notes

- Treat admin tools as privileged.
- Avoid changing server or Redis settings unless you understand the runtime
  effect.
- Do not use local default credentials in shared or production deployments.
- Prefer exported configuration backups before large administrative changes.

## Related Docs

- [Manager Overview](./manager-overview.md)
- [Configuration](../operator/configuration.md)
- [Health and Monitoring](../operator/health-and-monitoring.md)
