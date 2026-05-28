#!/bin/bash
# Stop all Odyssey Health Manager services
# This script stops all three services in the correct order with aggressive cleanup

set -e

echo "🛑 Stopping all Odyssey Health Manager services..."
echo ""

# Get the project root directory (parent of scripts directory)
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Define constants
FRONTEND_PORT=6500
BACKEND_PORT=6501
REDIS_CONTAINER_NAME="odyssey-health-manager-redis-dev"

# Track overall success
ALL_STOPPED=true

# Stop Frontend first (depends on Backend)
echo "🌐 Stopping Frontend..."
if "$PROJECT_ROOT/scripts/stop-frontend-dev.sh"; then
    echo "   ✅ Frontend stopped successfully"
else
    echo "   ⚠️  Frontend stop encountered issues"
    ALL_STOPPED=false
fi
echo ""

# Stop Backend next (depends on Redis)
echo "🔧 Stopping Backend..."
if "$PROJECT_ROOT/scripts/stop-backend-dev.sh"; then
    echo "   ✅ Backend stopped successfully"
else
    echo "   ⚠️  Backend stop encountered issues"
    ALL_STOPPED=false
fi
echo ""

# Stop Redis last
echo "📦 Stopping Redis..."
if "$PROJECT_ROOT/scripts/stop-redis-dev.sh"; then
    echo "   ✅ Redis stopped successfully"
else
    echo "   ⚠️  Redis stop encountered issues"
    ALL_STOPPED=false
fi
echo ""

# ============================================================================
# AGGRESSIVE CLEANUP OF LINGERING PROCESSES
# ============================================================================

echo "🧹 Cleaning up any lingering processes..."

KILLED_PROCESSES=false

# Kill any remaining tsx/astro processes
# Use more specific patterns to avoid killing VSCode processes
# The pattern "tsx watch src/server" is specific to the backend dev command
if pgrep -f "tsx watch src/server" >/dev/null 2>&1; then
    echo "   ⚠️  Killing lingering tsx processes"
    pkill -f "tsx watch src/server" 2>/dev/null || true
    KILLED_PROCESSES=true
fi

# Pattern "astro dev --host" is specific to the frontend dev command
if pgrep -f "astro dev --host" >/dev/null 2>&1; then
    echo "   ⚠️  Killing lingering astro processes"
    pkill -f "astro dev --host" 2>/dev/null || true
    KILLED_PROCESSES=true
fi

# Kill build info generator
if pgrep -f "generate-build-info" >/dev/null 2>&1; then
    echo "   ⚠️  Killing lingering build processes"
    pkill -f "generate-build-info" 2>/dev/null || true
    KILLED_PROCESSES=true
fi

# Kill processes listening on our ports
for port in $FRONTEND_PORT $BACKEND_PORT; do
    local_pid=$(lsof -ti:$port 2>/dev/null || true)
    if [ -n "$local_pid" ]; then
        echo "   ⚠️  Killing process on port $port (PID: $local_pid)"
        kill -TERM $local_pid 2>/dev/null || kill -KILL $local_pid 2>/dev/null || true
        KILLED_PROCESSES=true
    fi
done

# Wait a moment for processes to die
sleep 1

# Force kill if anything is still running on our ports
for port in $FRONTEND_PORT $BACKEND_PORT; do
    local_pid=$(lsof -ti:$port 2>/dev/null || true)
    if [ -n "$local_pid" ]; then
        echo "   ⚠️  Force killing stubborn process on port $port (PID: $local_pid)"
        kill -9 $local_pid 2>/dev/null || true
        KILLED_PROCESSES=true
    fi
done

# Force kill specific patterns if still running
if pgrep -f "tsx watch src/server" >/dev/null 2>&1; then
    echo "   ⚠️  Force killing stubborn tsx processes"
    pkill -9 -f "tsx watch src/server" 2>/dev/null || true
    KILLED_PROCESSES=true
fi

if pgrep -f "astro dev --host" >/dev/null 2>&1; then
    echo "   ⚠️  Force killing stubborn astro processes"
    pkill -9 -f "astro dev --host" 2>/dev/null || true
    KILLED_PROCESSES=true
fi

# Ensure Redis container is stopped
if docker ps --format '{{.Names}}' 2>/dev/null | grep -q "^${REDIS_CONTAINER_NAME}$"; then
    echo "   ⚠️  Force stopping Redis container"
    docker kill "${REDIS_CONTAINER_NAME}" 2>/dev/null || true
    docker rm "${REDIS_CONTAINER_NAME}" 2>/dev/null || true
    KILLED_PROCESSES=true
fi

if [ "$KILLED_PROCESSES" = false ]; then
    echo "   ✅ No lingering processes found"
fi

echo ""

# ============================================================================
# CLEANUP PID FILES
# ============================================================================

echo "🧹 Cleaning up PID files..."
rm -f "$PROJECT_ROOT/.frontend.pid" 2>/dev/null || true
rm -f "$PROJECT_ROOT/.backend.pid" 2>/dev/null || true
echo "   ✅ PID files cleaned up"
echo ""

# ============================================================================
# VERIFY PORTS ARE FREE
# ============================================================================

echo "🔍 Verifying ports are free..."
PORTS_BLOCKED=false

if lsof -i:$FRONTEND_PORT >/dev/null 2>&1; then
    echo "   ⚠️  Port $FRONTEND_PORT (Frontend) is still in use"
    PORTS_BLOCKED=true
fi

if lsof -i:$BACKEND_PORT >/dev/null 2>&1; then
    echo "   ⚠️  Port $BACKEND_PORT (Backend) is still in use"
    PORTS_BLOCKED=true
fi

# Note: Redis port 6379 is internal to devcontainer network namespace
# We check if Redis container is still running instead
if docker ps --format '{{.Names}}' 2>/dev/null | grep -q "^${REDIS_CONTAINER_NAME}$"; then
    echo "   ⚠️  Redis container is still running"
    PORTS_BLOCKED=true
fi

if [ "$PORTS_BLOCKED" = false ]; then
    echo "   ✅ All ports are free"
fi

echo ""

# ============================================================================
# FINAL STATUS
# ============================================================================

if [ "$ALL_STOPPED" = true ] && [ "$KILLED_PROCESSES" = false ] && [ "$PORTS_BLOCKED" = false ]; then
    echo "✅ All Odyssey Health Manager services have been stopped successfully!"
else
    if [ "$KILLED_PROCESSES" = true ]; then
        echo "⚠️  Had to forcefully kill some lingering processes"
    fi
    if [ "$PORTS_BLOCKED" = true ]; then
        echo "⚠️  Some resources are still blocked. You may need to manually check:"
        echo "   • lsof -i:$FRONTEND_PORT (Frontend)"
        echo "   • lsof -i:$BACKEND_PORT (Backend)"
        echo "   • docker ps | grep ${REDIS_CONTAINER_NAME} (Redis)"
    fi
    if [ "$ALL_STOPPED" = false ]; then
        echo "⚠️  Some service stop scripts reported issues"
    fi
fi
