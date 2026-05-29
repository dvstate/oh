# Manager Tools

Manager includes focused tools for operational inspection and troubleshooting.
Available tools depend on deployment configuration and user permissions.

## Sensor Tail

Sensor tail views help users inspect recent or streaming sensor data. Use this
when a mission is active but health state does not match expectations.

Common checks:

- Is any data arriving?
- Are sensor IDs correct?
- Are field IDs and types correct?
- Are timestamps current?

## SSH Terminal

The SSH terminal view provides browser access to configured SSH targets when
enabled. Use it only in environments where browser-based SSH access is approved.

Common checks:

- Is the target reachable?
- Are credentials or keys configured correctly?
- Is the current user authorized?

## Publisher Simulator

The Publisher Simulator is a standalone development/test tool, not a Manager
page. It is documented separately because it runs outside the Manager app.

See [Publisher Simulator](../tools/publisher-simulator.md).

## Related Docs

- [User Troubleshooting](./troubleshooting.md)
- [Operator Troubleshooting](../operator/troubleshooting.md)
