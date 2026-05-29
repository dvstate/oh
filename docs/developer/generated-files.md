# Generated Files

Generated files are derived artifacts. Do not edit them by hand.

## Current Generated Areas

| Path                                                         | Source                         |
| ------------------------------------------------------------ | ------------------------------ |
| `packages/contracts/generated/`                              | `packages/contracts/schemas/`  |
| `apps/manager/services/frontend/src/generated/build-info.ts` | Manager frontend build script. |

## How Generated Contract Files Work

1. Edit JSON Schema files under `packages/contracts/schemas`.
2. Run `pnpm contracts:build`.
3. Run `pnpm contracts:check`.
4. Commit source schema changes and regenerated artifacts together.

Generated contract files include banners identifying them as generated.

## Guardrails

Current guardrails:

- Generated-file banners.
- Contract stale-output checks.
- Contract example validation.
- Formatting checks.

Expected developer behavior:

- Do not add handwritten code inside generated directories.
- Do not edit generated output directly to fix tests.
- Regenerate from the source schema or source script.

## Related Docs

- [Contracts and Schemas](./contracts-and-schemas.md)
- [Commands](./commands.md)
