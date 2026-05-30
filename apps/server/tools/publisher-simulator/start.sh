#!/bin/bash
# Publisher Simulator - Start Script
# Builds and runs the publisher simulator as a standalone Docker container
# on the Odyssey Health Compose network so it can reach the Server by name.
#
# Prerequisites: the main stack must be running. From the monorepo root, run
# `pnpm compose:up` for the full stack or `pnpm server:dev:all` for Server-only
# development.

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

CONTAINER_NAME="oh-tools-publisher-simulator"
IMAGE_NAME="oh-tools-publisher-simulator"
COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-oh}"
NETWORK_NAME="${NETWORK_NAME:-${COMPOSE_PROJECT_NAME}_default}"
ODYSSEY_SERVER_URL="${ODYSSEY_SERVER_URL:-http://server:8000}"
LOG_LEVEL="${LOG_LEVEL:-DEBUG}"
PORT="${PORT:-8080}"

# Pre-flight checks
echo -e "${BLUE}[INFO]${NC} Running pre-flight checks..."

# Check if Docker is available
if ! docker info >/dev/null 2>&1; then
    echo -e "${RED}[ERROR]${NC} Docker is not running. Please start Docker and try again."
    exit 1
fi

# Check if the network exists (main stack must be running)
if ! docker network inspect "$NETWORK_NAME" >/dev/null 2>&1; then
    echo -e "${RED}[ERROR]${NC} Network '$NETWORK_NAME' not found."
    echo -e "${YELLOW}[HINT]${NC} Start the stack first: pnpm compose:up"
    exit 1
fi

# Check if the primary server container is running.
if ! docker ps --format '{{.Names}}' | grep -q "^${COMPOSE_PROJECT_NAME}-server-1$"; then
    echo -e "${YELLOW}[WARNING]${NC} Odyssey Server container not found. The simulator may not be able to connect."
fi

# Stop and remove existing container if running
if docker ps -a --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
    echo -e "${BLUE}[INFO]${NC} Removing existing ${CONTAINER_NAME} container..."
    docker stop "$CONTAINER_NAME" >/dev/null 2>&1 || true
    docker rm "$CONTAINER_NAME" >/dev/null 2>&1 || true
fi

# Build the image
echo -e "${BLUE}[INFO]${NC} Building ${IMAGE_NAME} image..."
docker build -t "$IMAGE_NAME" \
    -f "$SCRIPT_DIR/Dockerfile" \
    "$PROJECT_ROOT"

# Run the container
echo -e "${BLUE}[INFO]${NC} Starting ${CONTAINER_NAME}..."
docker run -d \
    --name "$CONTAINER_NAME" \
    --network "$NETWORK_NAME" \
    -p "${PORT}:8080" \
    -e "ODYSSEY_SERVER_URL=${ODYSSEY_SERVER_URL}" \
    -e "LOG_LEVEL=${LOG_LEVEL}" \
    "$IMAGE_NAME"

echo ""
echo -e "${GREEN}[SUCCESS]${NC} Publisher Simulator is running!"
echo ""
echo "  Web UI:    http://localhost:${PORT}"
echo "  Server:    ${ODYSSEY_SERVER_URL}"
echo "  Network:   ${NETWORK_NAME}"
echo ""
echo "  View logs: docker logs -f ${CONTAINER_NAME}"
echo "  Stop:      ./stop.sh"
