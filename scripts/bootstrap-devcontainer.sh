#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cd "$ROOT_DIR"

echo "Bootstrapping Odyssey Health monorepo devcontainer..."

if command -v corepack >/dev/null 2>&1; then
  corepack enable
  corepack prepare pnpm@10.17.1 --activate
fi

pnpm install
bash scripts/install-server-python-deps.sh
pnpm --dir apps/manager build:shared
pnpm --dir tests/integration exec playwright install-deps chromium
pnpm --dir tests/integration exec playwright install chromium

echo "Devcontainer bootstrap complete."
