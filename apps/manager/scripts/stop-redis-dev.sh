#!/bin/bash

# Stop and remove Redis container

set -e

CONTAINER_NAME="odyssey-health-manager-redis-dev"

echo "Stopping Redis container..."

# Check if container is running
if docker ps --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
    echo "   Stopping container: ${CONTAINER_NAME}"
    # Use a timeout to prevent hanging, and force kill if needed
    timeout 10 docker stop "${CONTAINER_NAME}" 2>/dev/null || {
        echo "   ⚠️  Container didn't stop gracefully, forcing kill..."
        docker kill "${CONTAINER_NAME}" 2>/dev/null || true
    }
    echo "✅ Redis container stopped"
else
    echo "   ℹ️  Redis container '${CONTAINER_NAME}' is not running"
fi

# Since the container was started with --rm, it should auto-remove
# But let's verify and clean up if needed
if docker ps -a --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
    echo "   Cleaning up remaining container..."
    docker rm -f "${CONTAINER_NAME}" 2>/dev/null || true
fi

# Final verification
if docker ps -a --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
    echo "❌ Warning: Container ${CONTAINER_NAME} still exists after cleanup attempt"
    exit 1
fi

echo "✅ Redis cleanup complete"
