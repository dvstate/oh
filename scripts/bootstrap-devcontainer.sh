#!/usr/bin/env bash

# Purpose: provision the Odyssey Health devcontainer after it is created.
# Used by: .devcontainer/devcontainer.json postCreateCommand.
# Notes: installs Node workspace dependencies, prepares the server Python
# environment, builds Manager shared artifacts, and installs Playwright browser
# dependencies needed by integration tests.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cd "$ROOT_DIR"

echo "Bootstrapping Odyssey Health monorepo devcontainer..."

if command -v corepack >/dev/null 2>&1; then
  corepack enable
  corepack prepare pnpm@10.17.1 --activate
fi

pnpm install

echo "Removing workspace Python virtual environments before devcontainer dependency install..."
find "$ROOT_DIR" -type d -name .venv -prune -exec rm -rf {} +

bash scripts/install-server-python-deps.sh
pnpm --dir apps/manager build:shared
pnpm --dir tests/integration exec playwright install-deps chromium
pnpm --dir tests/integration exec playwright install chromium

echo "Devcontainer bootstrap complete."
