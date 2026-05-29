# Versioning

Odyssey Health uses Changesets for release intent and package versioning.

## Commands

```sh
pnpm version:info
pnpm version:check
pnpm changeset
pnpm version-packages
pnpm release
```

## Versioned Units

| Unit              | Policy                                   |
| ----------------- | ---------------------------------------- |
| Manager packages  | Fixed together as Manager release units. |
| Server package    | Versioned as the Server release unit.    |
| Contracts package | Versioned for cross-app data contracts.  |
| Integration tests | Tooling-only, not a release artifact.    |
| Root package      | Tooling-only.                            |

## Docker Image Tags

Docker image tags are derived from package version policy. Use
`pnpm version:info` to inspect the current mapping and `pnpm version:check` to
validate it.

## Related Docs

- [VERSIONING.md](../../VERSIONING.md)
- [Contracts and Schemas](./contracts-and-schemas.md)
