#!/bin/bash

# This script runs the Astro/React frontend in development mode.

set -e

# Get the project root directory (parent of scripts directory)
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PID_FILE="$PROJECT_ROOT/.frontend.pid"
FRONTEND_PORT=6500

echo "Starting frontend development server..."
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
            echo "   The frontend requires port $port to be available."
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
            echo "   The frontend requires port $port to be available."
            echo ""
            echo "   To find the process: sudo ss -tlnp | grep :$port"
            return 1
        fi
    else
        if nc -z localhost $port 2>/dev/null; then
            echo "❌ ERROR: Port $port is already in use"
            echo "   The frontend requires port $port to be available."
            echo ""
            echo "   To find the process: sudo netstat -tlnp | grep :$port"
            return 1
        fi
    fi
    
    return 0
}

# Check if the required port is available
echo "   Checking port availability..."
if ! check_port_available $FRONTEND_PORT; then
    echo ""
    echo "⛔ Cannot start frontend - port $FRONTEND_PORT is not available"
    echo ""
    echo "IMPORTANT: The frontend must run on port $FRONTEND_PORT to avoid conflicts"
    echo "with the backend (port 6501). Astro would automatically use port 6501"
    echo "if 6500 is taken, which would prevent the backend from starting."
    exit 1
fi
echo "   ✅ Port $FRONTEND_PORT is available"

# Check if frontend is already running
if [ -f "$PID_FILE" ]; then
    OLD_PID=$(cat "$PID_FILE")
    if kill -0 $OLD_PID 2>/dev/null; then
        echo "⚠️  Frontend is already running (PID: $OLD_PID)"
        echo "   Please stop it first with: $PROJECT_ROOT/scripts/stop-frontend-dev.sh"
        exit 1
    else
        echo "   Removing stale PID file..."
        rm -f "$PID_FILE"
    fi
fi

# Function to cleanup on exit
cleanup() {
    echo ""
    echo "🛑 Stopping frontend server..."
    rm -f "$PID_FILE"
    exit
}

# Set up cleanup trap
trap cleanup INT TERM EXIT

cd "$PROJECT_ROOT/services/frontend"

# Start the frontend on port 6500 with --host to bind to all interfaces
# and --strictPort to prevent Astro from using a different port
echo "   Starting Astro with strict port binding..."
pnpm run dev -- --host --port $FRONTEND_PORT --strictPort &
FRONTEND_PID=$!

# Save PID to file
echo $FRONTEND_PID > "$PID_FILE"
echo "   Frontend started with PID: $FRONTEND_PID"

# Wait for the frontend process
wait $FRONTEND_PID
