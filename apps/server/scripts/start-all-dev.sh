#!/bin/bash

# Odyssey Health - Start Development Environment
# This script starts all services in development mode with live code changes

set -e  # Exit on any error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Function to show help
show_help() {
    echo "Usage: $0 [OPTIONS]"
    echo ""
    echo "Start Odyssey Health development environment with live code changes"
    echo ""
    echo "Options:"
    echo "  -f, --follow-logs    Follow logs after startup"
    echo "  -b, --build          Force rebuild of all containers"
    echo "  -h, --help          Show this help message"
    echo ""
    echo "Examples:"
    echo "  $0                   Start development environment"
    echo "  $0 --follow-logs     Start and follow logs"
    echo "  $0 --build           Force rebuild and start"
}

# Parse command line arguments
FOLLOW_LOGS=false
FORCE_BUILD=false

while [[ $# -gt 0 ]]; do
    case $1 in
        -f|--follow-logs)
            FOLLOW_LOGS=true
            shift
            ;;
        -b|--build)
            FORCE_BUILD=true
            shift
            ;;
        -h|--help)
            show_help
            exit 0
            ;;
        *)
            print_error "Unknown option: $1"
            show_help
            exit 1
            ;;
    esac
done

# Check if Docker is running
if ! docker info >/dev/null 2>&1; then
    print_error "Docker is not running. Please start Docker and try again."
    exit 1
fi

# Check if docker compose is available
if ! docker compose version >/dev/null 2>&1; then
    print_error "docker compose is not available. Please ensure Docker with compose plugin is installed."
    exit 1
fi

# Navigate to project root (assuming script is in scripts/ directory)
cd "$(dirname "$0")/.."

# Generate VERSION file for dev mode
# In production, the Dockerfile generates this at build time.
# In dev mode, source code is bind-mounted over /app, wiping the built VERSION file.
# So we generate it here into the odyssey-server directory where the bind mount picks it up.
if [[ -f "./scripts/generate_version.sh" ]]; then
    VERSION=$(bash ./scripts/generate_version.sh 2>/dev/null || echo "0.0.0-dev")
    echo "$VERSION" > ./services/odyssey-server/VERSION
    print_status "Generated VERSION: $VERSION"
fi

# Check if required compose files exist
if [[ ! -f "docker-compose.yml" ]]; then
    print_error "docker-compose.yml not found in project root"
    exit 1
fi

if [[ ! -f "docker-compose.dev.yml" ]]; then
    print_error "docker-compose.dev.yml not found in project root"
    exit 1
fi

# Detect devcontainer environment (docker-outside-of-docker)
# In this environment, bind mounts from /workspaces/... paths don't work
# because Docker runs on the host and cannot see container filesystem paths
COMPOSE_FILES="-f docker-compose.yml -f docker-compose.dev.yml"
IN_DEVCONTAINER=false

if [[ -n "${REMOTE_CONTAINERS:-}" ]] || [[ "$PWD" == /workspaces/* ]]; then
    if [[ -f "docker-compose.devcontainer.yml" ]]; then
        IN_DEVCONTAINER=true
        # Use devcontainer.yml INSTEAD of dev.yml (not in addition to)
        # This is because docker-compose merges arrays, so we can't "clear" volume mounts
        COMPOSE_FILES="-f docker-compose.yml -f docker-compose.devcontainer.yml"
        print_warning "Detected devcontainer environment - volume mounts disabled"
        print_warning "Code changes require rebuild: $0 --build"
    fi
fi

print_status "Starting Odyssey Health Development Environment..."
echo ""

# Stop any existing containers
print_status "Stopping any existing containers..."
docker compose $COMPOSE_FILES down >/dev/null 2>&1 || true

# Build and start services
if [[ "$FORCE_BUILD" == true ]]; then
    print_status "Force rebuilding and starting all services..."
    docker compose $COMPOSE_FILES up -d --build
else
    print_status "Starting all services (building if needed)..."
    docker compose $COMPOSE_FILES up -d --build
fi

# Wait a moment for services to initialize
print_status "Waiting for services to initialize..."
sleep 5

# Check service status
print_status "Checking service status..."
docker compose $COMPOSE_FILES ps

# Wait for health checks
print_status "Waiting for health checks to pass..."
max_attempts=30
attempt=0

while [[ $attempt -lt $max_attempts ]]; do
    if docker compose $COMPOSE_FILES ps | grep -q "unhealthy"; then
        echo -n "."
        sleep 2
        ((attempt++))
    else
        break
    fi
done

echo ""

if [[ $attempt -eq $max_attempts ]]; then
    print_warning "Some services may still be starting up. Check logs if needed."
else
    print_success "All services are healthy!"
fi

# Display connection information
echo ""
print_success " Development Environment Started Successfully!"
echo ""
echo " Service Endpoints:"
echo "  • Odyssey Server API: http://localhost:8000"
echo "  • Odyssey Server Health: http://localhost:8000/system/health"
echo "  • Odyssey Server Docs: http://localhost:8000/docs"
echo "  • Redis: localhost:6379"
echo "  • InfluxDB: http://localhost:8087"
echo ""
if [[ "$IN_DEVCONTAINER" == true ]]; then
    echo " Development Features (devcontainer mode):"
    echo "  • Code changes require rebuild (--build flag)"
    echo "  • Debug port available: localhost:5678"
    echo "  • Verbose logging enabled"
else
    echo " Development Features:"
    echo "  • Live code changes enabled (no rebuild needed)"
    echo "  • Debug port available: localhost:5678"
    echo "  • Verbose logging enabled"
    echo "  • FastAPI auto-reload active"
fi
echo ""
echo " Useful Commands:"
echo "  • View logs: docker compose $COMPOSE_FILES logs -f"
echo "  • Stop services: ./scripts/stop-all-dev.sh"
echo "  • Restart service: docker compose $COMPOSE_FILES restart <service>"
echo ""

# Follow logs if requested
if [[ "$FOLLOW_LOGS" == true ]]; then
    print_status "Following logs (Ctrl+C to stop)..."
    echo ""
    docker compose $COMPOSE_FILES logs -f
fi

print_success "Development environment is ready for development!"
