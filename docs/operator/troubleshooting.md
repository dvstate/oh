# Operator Troubleshooting

## Stack Does Not Start

- Run `pnpm compose:config` to confirm Compose renders.
- Confirm Docker is running.
- Confirm required ports are not already in use.
- Rebuild the devcontainer if `OH_REPO_ROOT` is missing.

## Manager UI Does Not Load

- Confirm `manager-nginx` is running.
- Check `pnpm compose:logs`.
- Confirm the frontend built successfully.
- Confirm port `6500` is forwarded.

## Manager Login Fails

- Confirm Manager backend is running.
- Confirm Redis is reachable.
- Confirm credentials match the current environment file.
- Check backend logs for auth or key errors.

## Odyssey Server Health Fails

- Confirm `odyssey-server` is running.
- Check server logs.
- Confirm Python dependencies were installed with `pnpm server:install`.
- Confirm Redis and other dependent services are running.

## Publisher Simulator Cannot Connect

- Confirm the main stack is running.
- Confirm the simulator is attached to the expected Docker network.
- In container mode, use `http://odyssey-server:8000` as the server URL.
- In direct local mode, use `http://localhost:8000`.

## Related Docs

- [Docker Compose](./docker-compose.md)
- [Configuration](./configuration.md)
- [Publisher Simulator](../tools/publisher-simulator.md)
