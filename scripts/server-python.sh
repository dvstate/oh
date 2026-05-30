#!/usr/bin/env bash

# Purpose: run a Python command with the server virtual environment when it is
# available.
# Used by: root/package scripts that lint or test the Python server code.
# Notes: falls back to python3 so basic commands still work before the venv has
# been provisioned.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VENV_PYTHON="${ODYSSEY_SERVER_VENV:-$ROOT_DIR/apps/server/.venv}/bin/python"

if [[ -x "$VENV_PYTHON" ]]; then
  exec "$VENV_PYTHON" "$@"
fi

exec python3 "$@"
