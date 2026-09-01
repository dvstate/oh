# Testing

Odyssey Health has several test layers. Use the smallest useful layer while
developing, and run the root gate before committing.

## Test Layers

| Layer                   | Command                         | Requires Stack |
| ----------------------- | ------------------------------- | -------------- |
| Format check            | `pnpm format:check`             | No             |
| Contracts               | `pnpm contracts:check`          | No             |
| Lint                    | `pnpm lint`                     | No             |
| Type checks             | `pnpm typecheck`                | No             |
| Package tests           | `pnpm test`                     | No             |
| Build                   | `pnpm build`                    | No             |
| Cold build              | `pnpm build:cold`               | No             |
| API smoke               | `pnpm test:integration`         | Yes            |
| Browser smoke           | `pnpm test:integration:browser` | Yes            |
| Full local verification | `pnpm check:full`               | Yes            |

## Normal Pre-Commit Gate

```sh
pnpm check
```

This is the default local confidence check before committing code.

## Live-Stack Verification

Start the stack:

```sh
pnpm compose:up
```

Then run:

```sh
pnpm test:integration
pnpm test:integration:browser
```

`pnpm check:full` runs a preflight check before the live-stack tests. The
preflight verifies that the full root Compose project is running, checks the
expected services, and probes the Manager and Odyssey Server endpoints. If a
server-only dev stack is running instead, start the full stack with
`pnpm compose:up`.

## Current Warnings

Manager lint currently reports warnings for existing unused variables and React
hook dependencies. Server tests currently report Pydantic v2 deprecation
warnings. These warnings are cleanup work, but they do not block the current
test gates.

## Related Docs

- [Integration Tests](../tools/integration-tests.md)
- [Browser Tests](../tools/browser-tests.md)
