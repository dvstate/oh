# Contributing

## Before Making Changes

- Open the repository root in the devcontainer when possible.
- Read [Repository Map](./repository-map.md) before moving code.
- Use root commands instead of ad hoc app-local commands when root scripts
  exist.

## Before Committing

Run:

```sh
pnpm check
```

If the change affects runtime integration, start the stack and run:

```sh
pnpm check:full
```

## Contracts

- Put cross-app shapes in `packages/contracts`.
- Keep app-local shapes app-local.
- Regenerate generated artifacts after contract schema changes.
- Do not edit generated files by hand.

## Documentation

Update docs when changing:

- User workflows.
- Commands.
- Configuration.
- Ports or services.
- Contracts or generated-file behavior.
- Tool usage.

## Repository Hygiene

- Do not commit real secrets.
- Do not commit local agent/editor artifacts.
- Keep dev/test defaults clearly documented.
- Avoid unrelated formatting churn outside configured formatting passes.
