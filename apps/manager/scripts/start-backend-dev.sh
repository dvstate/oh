#!/bin/bash

# This script runs the Node.js/Express backend in development mode.

set -e

# Get the project root directory (parent of scripts directory)
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PID_FILE="$PROJECT_ROOT/.backend.pid"
BACKEND_PORT=6501

echo "Starting backend development server..."
echo "Project root: $PROJECT_ROOT"

# Function to check if port is available
check_port_available() {
    local port=$1
    
    # Check if port is in use
    if command -v lsof >/dev/null 2>&1; then
        local port_info=$(lsof -i :$port 2>/dev/null | grep LISTEN | head -1)
        if [ ! -z "$port_info" ]; then
            local pid=$(echo "$port_info" | awk '{print $2}')
            local process=$(echo "$port_info" | awk '{print $1}')
            echo "❌ ERROR: Port $port is already in use by $process (PID: $pid)"
            echo "   The backend requires port $port to be available."
            echo ""
            echo "   To resolve this issue:"
            echo "   1. Stop the conflicting process: kill $pid"
            echo "   2. Or check what's running: ps -p $pid -f"
            return 1
        fi
    elif command -v ss >/dev/null 2>&1; then
        local port_info=$(ss -tlnp 2>/dev/null | grep ":$port " | head -1)
        if [ ! -z "$port_info" ]; then
            echo "❌ ERROR: Port $port is already in use"
            echo "   The backend requires port $port to be available."
            echo ""
            echo "   To find the process: sudo ss -tlnp | grep :$port"
            return 1
        fi
    else
        if nc -z localhost $port 2>/dev/null; then
            echo "❌ ERROR: Port $port is already in use"
            echo "   The backend requires port $port to be available."
            echo ""
            echo "   To find the process: sudo netstat -tlnp | grep :$port"
            return 1
        fi
    fi
    
    return 0
}

# Check if the required port is available
echo "   Checking port availability..."
if ! check_port_available $BACKEND_PORT; then
    echo ""
    echo "⛔ Cannot start backend - port $BACKEND_PORT is not available"
    echo ""
    echo "NOTE: This might happen if the frontend (Astro) is using this port."
    echo "Astro automatically uses the next available port if 6500 is taken."
    exit 1
fi
echo "   ✅ Port $BACKEND_PORT is available"

# Check if backend is already running
if [ -f "$PID_FILE" ]; then
    OLD_PID=$(cat "$PID_FILE")
    if kill -0 $OLD_PID 2>/dev/null; then
        echo "⚠️  Backend is already running (PID: $OLD_PID)"
        echo "   Please stop it first with: $PROJECT_ROOT/scripts/stop-backend-dev.sh"
        exit 1
    else
        echo "   Removing stale PID file..."
        rm -f "$PID_FILE"
    fi
fi

# Function to cleanup on exit
cleanup() {
    echo ""
    echo "🛑 Stopping backend server..."
    rm -f "$PID_FILE"
    exit
}

# Set up cleanup trap
trap cleanup INT TERM EXIT

# Build shared package
echo "   Building shared package..."
cd "$PROJECT_ROOT/shared" && pnpm run build
if [ $? -ne 0 ]; then
    echo "❌ Failed to build shared package"
    exit 1
fi
cd "$PROJECT_ROOT/services/backend"

# Start the backend on port 6501 and save its PID
PORT=$BACKEND_PORT pnpm run dev &
BACKEND_PID=$!

# Save PID to file
echo $BACKEND_PID > "$PID_FILE"
echo "   Backend started with PID: $BACKEND_PID"

# Wait for the backend process
wait $BACKEND_PID
