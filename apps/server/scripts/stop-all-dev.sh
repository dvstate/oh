#!/bin/bash

# Odyssey Health - Stop Development Environment
# This script stops all development services and optionally cleans up resources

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
    echo "Stop Odyssey Health development environment"
    echo ""
    echo "Options:"
    echo "  -v, --remove-volumes Remove data volumes (Redis and InfluxDB data)"
    echo "  -i, --remove-images  Remove built Docker images"
    echo "  -c, --cleanup        Full cleanup (volumes + images + networks)"
    echo "  -f, --force          Force stop without confirmation"
    echo "  -h, --help          Show this help message"
    echo ""
    echo "Examples:"
    echo "  $0                   Stop development environment"
    echo "  $0 --remove-volumes  Stop and remove data volumes"
    echo "  $0 --cleanup         Stop and perform full cleanup"
    echo "  $0 --force           Stop without confirmation prompts"
}

# Parse command line arguments
REMOVE_VOLUMES=false
REMOVE_IMAGES=false
FULL_CLEANUP=false
FORCE=false

while [[ $# -gt 0 ]]; do
    case $1 in
        -v|--remove-volumes)
            REMOVE_VOLUMES=true
            shift
            ;;
        -i|--remove-images)
            REMOVE_IMAGES=true
            shift
            ;;
        -c|--cleanup)
            FULL_CLEANUP=true
            REMOVE_VOLUMES=true
            REMOVE_IMAGES=true
            shift
            ;;
        -f|--force)
            FORCE=true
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
REPO_ROOT="$(cd ../.. && pwd -P)"

detect_container_id() {
    local cgroup_path
    local cgroup_id

    if [[ -f /proc/1/cpuset ]]; then
        cgroup_path="$(head -1 /proc/1/cpuset 2>/dev/null || true)"
        cgroup_id="$(basename "$cgroup_path" 2>/dev/null || true)"
        if [[ "$cgroup_id" =~ ^[a-f0-9]{12,64}$ ]]; then
            echo "$cgroup_id"
            return 0
        fi
    fi

    hostname
}

detect_host_repo_root() {
    local container_repo_root="$1"
    local container_id

    container_id="$(detect_container_id)"
    if [[ -z "$container_id" ]]; then
        return 1
    fi

    docker inspect "$container_id" \
        --format '{{range .Mounts}}{{printf "%s|%s\n" .Source .Destination}}{{end}}' 2>/dev/null |
        while IFS='|' read -r source destination; do
            if [[ -z "$source" ]] || [[ -z "$destination" ]]; then
                continue
            fi

            case "$container_repo_root/" in
                "$destination"/*)
                    relative_path="${container_repo_root#"$destination"}"
                    echo "${source}${relative_path}"
                    return 0
                    ;;
            esac
        done
}

configure_compose_repo_root() {
    local container_repo_root
    local detected_root

    container_repo_root="$REPO_ROOT"
    detected_root="$(detect_host_repo_root "$container_repo_root" || true)"

    if [[ -n "$detected_root" ]]; then
        export OH_REPO_ROOT="$detected_root"
    elif [[ -z "${OH_REPO_ROOT:-}" ]]; then
        export OH_REPO_ROOT="$container_repo_root"
    fi

    print_status "Using Docker host repo root: $OH_REPO_ROOT"
}

# Check if required compose files exist
if [[ ! -f "docker-compose.yml" ]]; then
    print_error "docker-compose.yml not found in server app root"
    exit 1
fi

if [[ ! -f "docker-compose.dev.yml" ]]; then
    print_error "docker-compose.dev.yml not found in server app root"
    exit 1
fi

COMPOSE_FILES="-f docker-compose.yml -f docker-compose.dev.yml"
COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-oh-dev-server}"
export COMPOSE_PROJECT_NAME
configure_compose_repo_root

print_status "Stopping Odyssey Health Development Environment..."
echo ""

# Check if services are running
if ! docker compose $COMPOSE_FILES ps -q | grep -q .; then
    print_warning "No development services appear to be running."
    if [[ "$FULL_CLEANUP" == true ]] || [[ "$REMOVE_VOLUMES" == true ]] || [[ "$REMOVE_IMAGES" == true ]]; then
        print_status "Proceeding with cleanup operations..."
    else
        print_status "Nothing to stop."
        exit 0
    fi
else
    # Show current service status
    print_status "Current service status:"
    docker compose $COMPOSE_FILES ps
    echo ""
fi

# Confirmation for destructive operations
if [[ "$FULL_CLEANUP" == true ]] && [[ "$FORCE" == false ]]; then
    print_warning "⚠️  FULL CLEANUP WARNING ⚠️"
    echo "This will:"
    echo "  • Stop all development services"
    echo "  • Remove all data volumes (Redis and InfluxDB data will be lost)"
    echo "  • Remove built Docker images"
    echo "  • Remove Docker networks"
    echo ""
    read -p "Continue with full cleanup? (y/N): " -n 1 -r
    echo ""
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        print_status "Full cleanup cancelled."
        FULL_CLEANUP=false
        REMOVE_VOLUMES=false
        REMOVE_IMAGES=false
    fi
elif [[ "$REMOVE_VOLUMES" == true ]] && [[ "$FORCE" == false ]]; then
    print_warning "⚠️  DATA LOSS WARNING ⚠️"
    echo "This will remove data volumes containing:"
    echo "  • Redis data (cache, queues, session data)"
    echo "  • InfluxDB data (all sensor data and time series)"
    echo ""
    read -p "Continue and remove data volumes? (y/N): " -n 1 -r
    echo ""
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        print_status "Volume removal cancelled."
        REMOVE_VOLUMES=false
        FULL_CLEANUP=false
    fi
fi

# Stop services
print_status "Stopping development services..."
if [[ "$REMOVE_VOLUMES" == true ]]; then
    docker compose $COMPOSE_FILES down -v
    print_success "Services stopped and volumes removed"
else
    docker compose $COMPOSE_FILES down
    print_success "Services stopped (volumes preserved)"
fi

# Remove images if requested
if [[ "$REMOVE_IMAGES" == true ]]; then
    print_status "Removing built Docker images..."
    
    # Get image names from compose files
    IMAGES=$(docker compose $COMPOSE_FILES config | grep 'image:' | awk '{print $2}' | grep -v 'redis\|influxdb' || true)
    
    # Remove built images (not base images like redis, influxdb)
    if docker images | grep -q "odyssey-health2"; then
        docker images | grep "odyssey-health2" | awk '{print $3}' | xargs docker rmi -f 2>/dev/null || true
        print_success "Built images removed"
    else
        print_status "No built images found to remove"
    fi
fi

# Additional cleanup if full cleanup requested
if [[ "$FULL_CLEANUP" == true ]]; then
    print_status "Performing additional cleanup..."
    
    # Remove orphaned containers
    docker container prune -f >/dev/null 2>&1 || true
    
    # Remove unused networks
    docker network prune -f >/dev/null 2>&1 || true
    
    # Remove dangling images
    docker image prune -f >/dev/null 2>&1 || true
    
    print_success "Additional cleanup completed"
fi

# Show final status
echo ""
print_success "Development Environment Stopped Successfully!"
echo ""

# Show what was done
echo "Actions Performed:"
echo "  • Stopped all development services"
if [[ "$REMOVE_VOLUMES" == true ]]; then
    echo "  • Removed data volumes (Redis and InfluxDB data)"
else
    echo "  • Preserved data volumes"
fi

if [[ "$REMOVE_IMAGES" == true ]]; then
    echo "  • Removed built Docker images"
else
    echo "  • Preserved Docker images"
fi

if [[ "$FULL_CLEANUP" == true ]]; then
    echo "  • Cleaned up orphaned containers and networks"
fi

echo ""

# Show restart information
echo "To Restart Development Environment:"
echo "  • Quick start from the monorepo root: pnpm server:dev:all"
echo "  • With logs: pnpm --dir apps/server run dev:all -- --follow-logs"
echo "  • Force rebuild: pnpm --dir apps/server run dev:all -- --build"
echo ""

# Show data recovery information if volumes were removed
if [[ "$REMOVE_VOLUMES" == true ]]; then
    print_warning "Data Recovery Information:"
    echo "  • Redis data has been permanently removed"
    echo "  • InfluxDB data has been permanently removed"
    echo "  • Next startup will initialize fresh databases"
    echo "  • Any cached authentication tokens will need to be regenerated"
    echo ""
fi

# Show disk space information
FREED_SPACE=$(docker system df 2>/dev/null | tail -n +2 | awk '{sum += $4} END {print sum}' || echo "unknown")
if [[ "$FREED_SPACE" != "unknown" ]] && [[ "$FULL_CLEANUP" == true ]]; then
    print_status "Disk space management:"
    echo "  • Run 'docker system df' to check Docker disk usage"
    echo "  • Run 'docker system prune -a' for more aggressive cleanup"
fi

print_success "Development environment cleanup complete!"
