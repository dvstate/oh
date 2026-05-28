#!/bin/bash
# Start Redis container sharing the devcontainer's network namespace.
# This allows Redis to be accessible at localhost:6379 from within the devcontainer
# without needing to bind any host ports (avoiding conflicts with devcontainer port mappings).

set -e

# Get the project root directory (parent of scripts directory)
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTAINER_NAME="odyssey-health-manager-redis-dev"

echo "Starting Redis container with devcontainer network sharing..."
echo "Project root: $PROJECT_ROOT"

# Get the devcontainer's container ID
# Method 1: Check /proc/1/cpuset (works in most Docker setups)
# Method 2: Use hostname (often the container ID in Docker)
get_devcontainer_id() {
    # Try to get from cgroup (works in Docker)
    if [ -f /proc/1/cpuset ]; then
        local cgroup_path=$(cat /proc/1/cpuset 2>/dev/null | head -1)
        local container_id=$(basename "$cgroup_path" 2>/dev/null)
        if [ -n "$container_id" ] && [ "$container_id" != "/" ]; then
            # Validate it looks like a container ID (64 hex chars or short form)
            if [[ "$container_id" =~ ^[a-f0-9]{12,64}$ ]]; then
                echo "$container_id"
                return 0
            fi
        fi
    fi
    
    # Try hostname (often the container ID)
    local hostname_id=$(hostname 2>/dev/null)
    if [[ "$hostname_id" =~ ^[a-f0-9]{12,64}$ ]]; then
        echo "$hostname_id"
        return 0
    fi
    
    # Try to find our devcontainer by pattern matching
    local matched_id=$(docker ps --filter "name=odyssey-health-manager" --format '{{.ID}}' 2>/dev/null | head -1)
    if [ -n "$matched_id" ]; then
        echo "$matched_id"
        return 0
    fi
    
    return 1
}

# Check if container already exists and is running
if docker ps --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
    echo "✅ Container '${CONTAINER_NAME}' is already running."
    # Verify Redis is responding
    if docker exec "${CONTAINER_NAME}" redis-cli ping >/dev/null 2>&1; then
        echo "✅ Redis is responding to ping"
        exit 0
    else
        echo "⚠️  Container exists but Redis not responding, restarting..."
        docker stop "${CONTAINER_NAME}" 2>/dev/null || true
        docker rm "${CONTAINER_NAME}" 2>/dev/null || true
    fi
fi

# Remove stopped container if it exists
if docker ps -a --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
    echo "   Removing stopped container..."
    docker rm "${CONTAINER_NAME}" >/dev/null 2>&1
fi

# Get the devcontainer ID for network sharing
DEVCONTAINER_ID=$(get_devcontainer_id)
if [ -z "$DEVCONTAINER_ID" ]; then
    echo "❌ Could not determine devcontainer ID"
    echo "   This script is designed to run inside a devcontainer."
    echo "   Falling back to host network mode..."
    NETWORK_MODE="--network host"
else
    echo "   Devcontainer ID: $DEVCONTAINER_ID"
    NETWORK_MODE="--network container:$DEVCONTAINER_ID"
fi

echo "Starting new Redis container..."

# Start Redis sharing the devcontainer's network namespace
# This makes Redis accessible at localhost:6379 from within the devcontainer
# No port mapping needed since we're sharing the network namespace
docker run -d \
    --name "${CONTAINER_NAME}" \
    $NETWORK_MODE \
    -v redis_data:/data \
    redis:7-alpine \
    redis-server --appendonly yes --protected-mode no --maxmemory 128mb --maxmemory-policy allkeys-lru

echo "   Started with network mode: $NETWORK_MODE"

# Wait for Redis to start
echo "Waiting for Redis to be ready..."
for i in {1..15}; do
    # Check if Redis is responding
    # When using container network, we can check directly via localhost
    if docker exec "${CONTAINER_NAME}" redis-cli ping >/dev/null 2>&1; then
        echo "✅ Redis container started successfully"
        echo "   Redis is accessible at localhost:6379 from within the devcontainer"
        exit 0
    fi
    echo "   Waiting for Redis... (attempt $i/15)"
    sleep 1
done

echo "❌ Redis container failed to start properly"
echo ""
echo "Container logs:"
docker logs "${CONTAINER_NAME}" 2>&1 | tail -20
exit 1
