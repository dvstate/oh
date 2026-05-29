# Contracts and Schemas

Cross-app data shapes are defined in `packages/contracts` as JSON Schema.
Generated TypeScript and Python artifacts are derived from those schemas.

## Source of Truth

| Scope                                   | Source                                    |
| --------------------------------------- | ----------------------------------------- |
| Cross-app Manager/Server contract       | `packages/contracts/schemas`              |
| Contract examples                       | `packages/contracts/examples`             |
| Generated TypeScript contract artifacts | `packages/contracts/generated/typescript` |
| Generated Python contract artifacts     | `packages/contracts/generated/python`     |
| Manager-only shared schemas/types       | `apps/manager/shared`                     |
| Server runtime Pydantic models          | `apps/server/shared/models.py`            |

## Decision Rules

| Situation                                 | Action                                         |
| ----------------------------------------- | ---------------------------------------------- |
| Shape crosses Manager/Server boundary     | Put it in `packages/contracts`.                |
| Shape is used only inside Manager         | Keep it in Manager shared code.                |
| Shape is used only inside Server          | Keep it in server code.                        |
| Shape is generated                        | Edit the source schema, then regenerate.       |
| Runtime validator behavior differs by app | Keep local validators and add alignment tests. |

## Current Model

The contract package currently provides:

- Canonical JSON Schemas.
- Valid and invalid examples.
- Generated TypeScript and Python artifacts.
- Generated-file banners.
- Stale generated output checks.
- Alignment tests in Manager and Server.

Runtime validators are not yet fully generated from the contract artifacts.
Manager and Server still contain local runtime validation code where needed.

## Commands

```sh
pnpm contracts:build
pnpm contracts:check
```

## Related Docs

- [Generated Files](./generated-files.md)
- [Versioning](./versioning.md)
- [packages/contracts README](../../packages/contracts/README.md)
