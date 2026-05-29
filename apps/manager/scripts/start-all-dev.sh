#!/bin/bash

# Start all Odyssey Health Manager services
# This script starts Redis, Backend, and Frontend in the correct order with proper dependency handling

set -e

echo "Starting all Odyssey Health Manager services..."
echo ""

# Get the project root directory (parent of scripts directory)
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Define required ports
FRONTEND_PORT=6500
BACKEND_PORT=6501
# Note: Redis runs in devcontainer's network namespace, no external port needed
REDIS_CONTAINER_NAME="odyssey-health-manager-redis-dev"

# ============================================================================
# CLEANUP FUNCTIONS
# ============================================================================

# Function to clean up any existing services before starting
# This ensures a clean slate, especially after devcontainer rebuilds
pre_cleanup() {
    echo "🧹 Pre-startup cleanup..."
    
    # Kill any existing frontend processes
    if pkill -f "astro dev" 2>/dev/null; then
        echo "   Stopped existing Astro processes"
    fi
    
    # Kill any existing backend processes
    if pkill -f "tsx watch" 2>/dev/null; then
        echo "   Stopped existing tsx processes"
    fi
    
    # Kill processes on specific ports
    for port in $FRONTEND_PORT $BACKEND_PORT; do
        local pid=$(lsof -ti:$port 2>/dev/null || true)
        if [ -n "$pid" ]; then
            echo "   Stopping process on port $port (PID: $pid)"
            kill -TERM $pid 2>/dev/null || kill -KILL $pid 2>/dev/null || true
        fi
    done
    
    # Stop and remove any existing Redis container
    if docker ps -a --format '{{.Names}}' 2>/dev/null | grep -q "^${REDIS_CONTAINER_NAME}$"; then
        echo "   Stopping existing Redis container..."
        docker stop "${REDIS_CONTAINER_NAME}" 2>/dev/null || true
        docker rm "${REDIS_CONTAINER_NAME}" 2>/dev/null || true
    fi
    
    # Clean up PID files
    rm -f "$PROJECT_ROOT/.frontend.pid" 2>/dev/null || true
    rm -f "$PROJECT_ROOT/.backend.pid" 2>/dev/null || true
    
    # Wait a moment for processes to fully terminate
    sleep 1
    
    echo "   ✅ Pre-startup cleanup complete"
    echo ""
}

# Function to aggressively stop all services (used on failure or interrupt)
cleanup_services() {
    echo ""
    echo "🛑 Stopping all services..."
    
    # Stop Redis container first
    if docker ps --format '{{.Names}}' 2>/dev/null | grep -q "^${REDIS_CONTAINER_NAME}$"; then
        echo "   Stopping Redis container..."
        timeout 5 docker stop "${REDIS_CONTAINER_NAME}" 2>/dev/null || {
            echo "   Force killing Redis container..."
            docker kill "${REDIS_CONTAINER_NAME}" 2>/dev/null || true
        }
    fi
    
    # Kill Node.js/Astro processes aggressively
    echo "   Stopping Node.js processes..."
    pkill -f "astro dev" 2>/dev/null || true
    pkill -f "tsx watch" 2>/dev/null || true
    pkill -f "node scripts/generate-build-info" 2>/dev/null || true
    
    # Kill by port as fallback
    for port in $FRONTEND_PORT $BACKEND_PORT; do
        local pid=$(lsof -ti:$port 2>/dev/null || true)
        if [ -n "$pid" ]; then
            kill -TERM $pid 2>/dev/null || kill -KILL $pid 2>/dev/null || true
        fi
    done
    
    # Wait and force kill if needed
    sleep 1
    pkill -9 -f "astro dev" 2>/dev/null || true
    pkill -9 -f "tsx watch" 2>/dev/null || true
    
    # Clean up PID files
    rm -f "$PROJECT_ROOT/.frontend.pid" 2>/dev/null || true
    rm -f "$PROJECT_ROOT/.backend.pid" 2>/dev/null || true
    
    echo "✅ All services stopped."
}

# ============================================================================
# PORT CHECKING FUNCTIONS
# ============================================================================

# Function to check if a port is in use (local processes)
# Outputs port info if found, empty string if not
# Always returns 0 to avoid set -e issues
check_port_local() {
    local port=$1
    local port_info=""
    
    if command -v lsof >/dev/null 2>&1; then
        port_info=$(lsof -i :$port 2>/dev/null | grep LISTEN | head -1 || true)
    elif command -v ss >/dev/null 2>&1; then
        port_info=$(ss -tlnp 2>/dev/null | grep ":$port " | head -1 || true)
    fi
    
    if [ -n "$port_info" ]; then
        echo "$port_info"
    fi
    # Always return 0 - caller checks output, not return code
    return 0
}

# Function to check if a Docker container is using a port
# Outputs container info if found, empty string if not
# Always returns 0 to avoid set -e issues
check_docker_port() {
    local port=$1
    
    # Check if any Docker container has this port mapped
    local containers=$(docker ps --format '{{.ID}} {{.Names}} {{.Ports}}' 2>/dev/null | grep ":${port}->" || true)
    if [ -n "$containers" ]; then
        echo "$containers"
    fi
    # Always return 0 - caller checks output, not return code
    return 0
}

# Comprehensive port check that works in devcontainer environments
check_port() {
    local port=$1
    local service_name=$2
    
    # First check local processes
    local local_info=$(check_port_local $port)
    if [ -n "$local_info" ]; then
        local pid=$(echo "$local_info" | awk '{print $2}')
        local process=$(echo "$local_info" | awk '{print $1}')
        echo "❌ ERROR: Port $port is already in use by $process (PID: $pid)"
        echo "   This port is required for $service_name"
        echo ""
        echo "   To resolve this issue, you can:"
        echo "   1. Stop the process using: kill $pid"
        echo "   2. Or check what's running: ps -p $pid -f"
        echo ""
        return 1
    fi
    
    # Then check Docker containers (critical for devcontainer)
    local docker_info=$(check_docker_port $port)
    if [ -n "$docker_info" ]; then
        local container_name=$(echo "$docker_info" | awk '{print $2}')
        local container_id=$(echo "$docker_info" | awk '{print $1}')
        echo "❌ ERROR: Port $port is already in use by Docker container '$container_name'"
        echo "   This port is required for $service_name"
        echo ""
        echo "   To resolve this issue, you can:"
        echo "   1. Stop the container: docker stop $container_name"
        echo "   2. Or remove it: docker rm -f $container_name"
        echo ""
        return 1
    fi
    
    return 0
}

# ============================================================================
# HEALTH CHECK FUNCTIONS
# ============================================================================

check_redis_health() {
    local max_attempts=30
    local attempt=1
    local wait_time=1
    
    while [ $attempt -le $max_attempts ]; do
        # Check if Redis container is running
        if ! docker ps --format '{{.Names}}' 2>/dev/null | grep -q "^${REDIS_CONTAINER_NAME}$"; then
            echo "   ⏳ Waiting for Redis container to start... (attempt $attempt/$max_attempts)"
            sleep $wait_time
            attempt=$((attempt + 1))
            continue
        fi
        
        # Check if Redis is responding
        if docker exec "${REDIS_CONTAINER_NAME}" redis-cli ping >/dev/null 2>&1; then
            echo "   ✅ Redis is responding to ping"
            return 0
        fi
        
        echo "   ⏳ Waiting for Redis to respond... (attempt $attempt/$max_attempts)"
        sleep $wait_time
        attempt=$((attempt + 1))
        
        # Exponential backoff, capped at 3 seconds
        if [ $wait_time -lt 3 ]; then
            wait_time=$((wait_time + 1))
        fi
    done
    
    echo "   ❌ Redis failed to start after $max_attempts attempts"
    # Show container logs if available
    if docker ps -a --format '{{.Names}}' 2>/dev/null | grep -q "^${REDIS_CONTAINER_NAME}$"; then
        echo ""
        echo "   Redis container logs:"
        docker logs --tail 20 "${REDIS_CONTAINER_NAME}" 2>&1 | sed 's/^/   /'
    fi
    return 1
}

check_backend_health() {
    local max_attempts=30
    local attempt=1
    local wait_time=1
    
    while [ $attempt -le $max_attempts ]; do
        if curl -s -f http://localhost:$BACKEND_PORT/health >/dev/null 2>&1; then
            local status=$(curl -s http://localhost:$BACKEND_PORT/health | grep -o '"status":"[^"]*"' | cut -d'"' -f4)
            if [ "$status" = "healthy" ]; then
                echo "   ✅ Backend is healthy and responding"
                return 0
            fi
        fi
        
        echo "   ⏳ Waiting for Backend... (attempt $attempt/$max_attempts)"
        sleep $wait_time
        attempt=$((attempt + 1))
        
        if [ $wait_time -lt 3 ]; then
            wait_time=$((wait_time + 1))
        fi
    done
    
    echo "   ❌ Backend failed to start after $max_attempts attempts"
    return 1
}

check_frontend_health() {
    local max_attempts=30
    local attempt=1
    local wait_time=1
    
    while [ $attempt -le $max_attempts ]; do
        if curl -s -f http://localhost:$FRONTEND_PORT >/dev/null 2>&1; then
            echo "   ✅ Frontend is responding"
            return 0
        fi
        
        echo "   ⏳ Waiting for Frontend... (attempt $attempt/$max_attempts)"
        sleep $wait_time
        attempt=$((attempt + 1))
        
        if [ $wait_time -lt 3 ]; then
            wait_time=$((wait_time + 1))
        fi
    done
    
    echo "   ❌ Frontend failed to start after $max_attempts attempts"
    return 1
}

# ============================================================================
# MAIN SCRIPT
# ============================================================================

# Set up cleanup trap FIRST so it catches any failures
trap cleanup_services INT TERM

# Pre-startup cleanup to ensure clean state
pre_cleanup

# Check all required ports before starting anything
echo "🔍 Checking for port availability..."
echo ""

PORT_CHECK_FAILED=false

# Check Frontend port
if ! check_port $FRONTEND_PORT "Frontend (Astro)"; then
    PORT_CHECK_FAILED=true
fi

# Check Backend port
if ! check_port $BACKEND_PORT "Backend (Express)"; then
    PORT_CHECK_FAILED=true
fi

# Note: Redis port check removed - Redis now runs in devcontainer's network namespace
# and doesn't require an external port binding

if [ "$PORT_CHECK_FAILED" = true ]; then
    echo "⛔ Cannot start services due to port conflicts"
    echo ""
    echo "Please resolve the port conflicts above and try again."
    exit 1
fi

echo "✅ All required ports are available"
echo ""

# Build shared package first
echo "📦 Building shared package..."
cd "$PROJECT_ROOT/shared"
if pnpm run build; then
    echo "   ✅ Shared package built successfully"
else
    echo "   ❌ Failed to build shared package"
    exit 1
fi
cd "$PROJECT_ROOT"
echo ""

# ============================================================================
# SEQUENTIAL SERVICE STARTUP (Redis → Backend → Frontend)
# ============================================================================

# Step 1: Start Redis and wait for it to be ready
echo "📦 Starting Redis..."
"$PROJECT_ROOT/scripts/start-redis-dev.sh" &
REDIS_SCRIPT_PID=$!

echo "🔍 Waiting for Redis to be fully ready..."
if ! check_redis_health; then
    echo "❌ Redis failed to start properly"
    cleanup_services
    exit 1
fi
echo ""

# Step 2: Start Backend and wait for it to be ready (depends on Redis)
echo "🔧 Starting Backend..."
"$PROJECT_ROOT/scripts/start-backend-dev.sh" &
BACKEND_SCRIPT_PID=$!

echo "🔍 Waiting for Backend to be fully ready..."
if ! check_backend_health; then
    echo "❌ Backend failed to start properly"
    cleanup_services
    exit 1
fi
echo ""

# Step 3: Start Frontend and wait for it to be ready
echo "🌐 Starting Frontend..."
"$PROJECT_ROOT/scripts/start-frontend-dev.sh" &
FRONTEND_SCRIPT_PID=$!

echo "🔍 Waiting for Frontend to be fully ready..."
if ! check_frontend_health; then
    echo "❌ Frontend failed to start properly"
    cleanup_services
    exit 1
fi
echo ""

# ============================================================================
# ALL SERVICES READY
# ============================================================================

echo "🎉 All Odyssey Health Manager services are ready!"
echo ""
echo "   ✅ Frontend: http://localhost:$FRONTEND_PORT (Astro Development Server)"
echo "   ✅ Backend:  http://localhost:$BACKEND_PORT (Express API Server)"
echo "   ✅ Redis:    localhost:6379 (Redis in devcontainer network namespace)"
echo ""
echo "💡 To stop all services: Press Ctrl+C"
echo ""

# Wait for all background processes
# Using 'wait' without arguments waits for all background jobs
wait
