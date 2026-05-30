#!/usr/bin/env bash

# Purpose: print the short Odyssey Health welcome banner for attached VS Code
# devcontainer sessions.
# Used by: .devcontainer/devcontainer.json postAttachCommand.
# Notes: keep this minimal and focused on the first commands a developer needs.

set -euo pipefail

cat <<'WELCOME'

Odyssey Health System

- Build: pnpm build
- Run: pnpm compose:up
- Before commit/push: pnpm check
- Full stack validation: pnpm check:full
- Docs: docs/README.md

WELCOME
