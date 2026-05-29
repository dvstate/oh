# Odyssey Contracts

Shared language-neutral contracts for Odyssey Health.

This package is the canonical home for shared Odyssey Health wire/data
contracts. It should contain shapes that cross app, package, service, stored
file, publisher, or external-client boundaries.

App-local types should stay in their app. Do not move UI props, form-only
state, repository internals, or service-private implementation details here.

## Layout

```text
schemas/                 Hand-authored JSON Schemas.
examples/valid/          Hand-authored valid payload examples.
examples/invalid/        Hand-authored invalid payload examples.
generated/typescript/    Generated TypeScript artifacts. Do not edit.
generated/python/        Generated Python artifacts. Do not edit.
scripts/                 Contract generation and guardrail scripts.
```

## Workflow

Edit schemas and examples, then regenerate:

```bash
pnpm --dir packages/contracts contracts:generate
pnpm --dir packages/contracts contracts:check
```

Never edit files under `generated/` directly. To change generated output, edit
the source schema or generator and regenerate.

## Source Of Truth And Generated Artifacts

The hand-authored JSON Schemas in `schemas/` are the canonical definitions for
shared cross-boundary payloads. For example, the Odyssey mission contract is
defined in `schemas/mission.schema.json`.

`contracts:generate` currently produces:

- TypeScript schema exports in `generated/typescript/schemas.js`.
- TypeScript type declarations in `generated/typescript/types.d.ts`, including
  the generated `Mission` interface.
- Python schema exports in `generated/python/schemas.py`.
- Python `TypedDict` declarations in `generated/python/types.py`.

Applications may import the generated contract types when they need a
cross-boundary payload shape. Existing app-local runtime validators have not all
been replaced by generated validators yet.

## Alignment Checks And Limitations

Current consumers use a transitional model:

- Shared wire/data schemas live once in this package as JSON Schema.
- Generated TypeScript/Python artifacts are checked for stale output by
  `contracts:check`.
- Valid and invalid examples are validated against the JSON Schemas by
  `contracts:check`.
- Manager shared types are compile-time checked against generated TypeScript
  contract types.
- Server tests compare selected server models/enums against generated Python
  contract schemas.

The compile-time TypeScript alignment checks are structural checks. They catch
many shape mismatches, but they do not prove full JSON Schema runtime
equivalence. TypeScript cannot express every JSON Schema constraint, including
regular-expression patterns, string length bounds, date-time formats,
`additionalProperties: false`, and every nested runtime validation rule.

Until runtime validators are generated or directly driven from these schemas,
manager Zod validators and server Pydantic/manual validators remain app-local
runtime validation code. When changing a shared payload, update the JSON Schema
first, regenerate artifacts, and then update any app-local validators that are
still intentionally present.

## Current Scope

The initial extracted contract slice covers:

- health checks
- health check groups
- missions and dashboard health-check references
- active mission state/request payloads

Additional shared contracts should be added only when they cross a real
boundary.
