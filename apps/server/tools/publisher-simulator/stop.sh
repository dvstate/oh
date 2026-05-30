#!/bin/bash
# Publisher Simulator - Stop Script
# Stops and removes the publisher simulator container

RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
NC='\033[0m'

CONTAINER_NAME="oh-tools-publisher-simulator"

if docker ps -a --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
    echo -e "${BLUE}[INFO]${NC} Stopping ${CONTAINER_NAME}..."
    docker stop "$CONTAINER_NAME" >/dev/null 2>&1 || true
    docker rm "$CONTAINER_NAME" >/dev/null 2>&1 || true
    echo -e "${GREEN}[SUCCESS]${NC} Publisher Simulator stopped and removed."
else
    echo -e "${BLUE}[INFO]${NC} Publisher Simulator is not running."
fi
