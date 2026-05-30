#!/usr/bin/env bash

# Purpose: create or refresh the Python virtual environment for the server app.
# Used by: devcontainer bootstrap and server test/check scripts.
# Notes: ODYSSEY_SERVER_VENV can override the venv location, and
# ODYSSEY_SERVER_PYTHON can select a specific Python 3.10+ executable.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVER_DIR="$ROOT_DIR/apps/server"
VENV_DIR="${ODYSSEY_SERVER_VENV:-$SERVER_DIR/.venv}"
PYTHON_BIN="${ODYSSEY_SERVER_PYTHON:-}"

if [[ -z "$PYTHON_BIN" ]]; then
  for candidate in python3.11 python3.10 python3; do
    if command -v "$candidate" >/dev/null 2>&1; then
      PYTHON_BIN="$candidate"
      break
    fi
  done
fi

if [[ -z "$PYTHON_BIN" ]]; then
  echo "Python 3.10 or newer is required, but no python3 executable was found." >&2
  exit 1
fi

PYTHON_VERSION="$("$PYTHON_BIN" -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")')"

if ! "$PYTHON_BIN" -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 10) else 1)'; then
  echo "Python 3.10 or newer is required for server test dependencies; found Python $PYTHON_VERSION at $PYTHON_BIN." >&2
  echo "Open the root devcontainer or set ODYSSEY_SERVER_PYTHON to a Python 3.10+ executable." >&2
  exit 1
fi

echo "Preparing server Python environment at $VENV_DIR with $PYTHON_BIN ($PYTHON_VERSION)"

"$PYTHON_BIN" -m venv "$VENV_DIR"

"$VENV_DIR/bin/python" -m pip install --upgrade pip
"$VENV_DIR/bin/python" -m pip install -r "$SERVER_DIR/requirements-dev.txt"

echo "Server Python environment ready."
