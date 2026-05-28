#!/bin/bash

# Stop all Odyssey Health Manager services in production mode using Docker Compose
# This script gracefully stops all services and cleans up resources

set -e

echo "🛑 Stopping Odyssey Health Manager Production Services..."
echo ""

# Get the project root directory (parent of scripts directory)
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Parse command line arguments
REMOVE_VOLUMES=false
REMOVE_IMAGES=false

while [[ $# -gt 0 ]]; do
    case $1 in
        --remove-volumes)
            REMOVE_VOLUMES=true
            shift
            ;;
        --remove-images)
            REMOVE_IMAGES=true
            shift
            ;;
        --help|-h)
            echo "Usage: $0 [OPTIONS]"
            echo ""
            echo "Options:"
            echo "  --remove-volumes    Remove data volumes (WARNING: This will delete all data!)"
            echo "  --remove-images     Remove built images after stopping"
            echo "  --help, -h          Show this help message"
            echo ""
            exit 0
            ;;
        *)
            echo "Unknown option: $1"
            echo "Use --help for usage information"
            exit 1
            ;;
    esac
done

# Pre-flight checks
echo "🔍 Running pre-flight checks..."

# Check if Docker is available
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed or not in PATH"
    exit 1
fi

# Check if Docker Compose is available
if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
    echo "❌ Docker Compose is not installed or not in PATH"
    exit 1
fi

# Check if Docker daemon is running
if ! docker info &> /dev/null; then
    echo "❌ Docker daemon is not running"
    exit 1
fi

echo "   ✅ Docker and Docker Compose are available"

# Change to project root
cd "$PROJECT_ROOT"

# Check if docker-compose.yml exists
if [ ! -f "docker-compose.yml" ]; then
    echo "❌ docker-compose.yml not found in project root"
    exit 1
fi

echo "   ✅ docker-compose.yml found"
echo ""

# Check if any services are running
RUNNING_SERVICES=$(docker-compose ps --services --filter "status=running" 2>/dev/null | wc -l)

if [ "$RUNNING_SERVICES" -eq 0 ]; then
    echo "ℹ️  No services are currently running"
    echo ""
else
    echo "📊 Current service status:"
    docker-compose ps
    echo ""
fi

# Function to stop services with timeout
stop_services() {
    echo "🛑 Stopping services gracefully..."
    
    # Try graceful shutdown first
    if docker-compose down --timeout 30 2>/dev/null; then
        echo "   ✅ Services stopped gracefully"
        return 0
    else
        echo "   ⚠️  Graceful shutdown failed, forcing stop..."
        
        # Force stop containers
        docker-compose kill 2>/dev/null || true
        
        # Remove containers
        docker-compose rm -f 2>/dev/null || true
        
        echo "   ✅ Services force stopped"
        return 0
    fi
}

# Function to remove volumes
remove_volumes() {
    if [ "$REMOVE_VOLUMES" = true ]; then
        echo ""
        echo "⚠️  WARNING: Removing data volumes will delete all stored data!"
        echo "   This includes Redis data and any other persistent data."
        echo ""
        read -p "Are you sure you want to continue? (yes/no): " -r
        echo ""
        
        if [[ $REPLY =~ ^[Yy][Ee][Ss]$ ]]; then
            echo "🗑️  Removing volumes..."
            docker-compose down -v --timeout 30 2>/dev/null || true
            
            # Also remove named volumes explicitly
            docker volume rm odyssey_health_manager_redis_data 2>/dev/null || true
            
            echo "   ✅ Volumes removed"
        else
            echo "   ℹ️  Volume removal cancelled"
        fi
    fi
}

# Function to remove images
remove_images() {
    if [ "$REMOVE_IMAGES" = true ]; then
        echo ""
        echo "🗑️  Removing built images..."
        
        # Remove images built by docker-compose
        docker-compose down --rmi local --timeout 30 2>/dev/null || {
            echo "   ⚠️  Some images could not be removed automatically"
            
            # Try to remove images manually
            for image in "odyssey_health_manager_frontend" "odyssey_health_manager_backend"; do
                if docker images -q "$image" 2>/dev/null | grep -q .; then
                    echo "   Removing image: $image"
                    docker rmi "$image" 2>/dev/null || echo "   ⚠️  Could not remove $image"
                fi
            done
        }
        
        echo "   ✅ Image cleanup complete"
    fi
}

# Function to cleanup network
cleanup_network() {
    echo ""
    echo "🌐 Cleaning up networks..."
    
    # Remove the custom network if it exists and is not in use
    if docker network ls --format '{{.Name}}' | grep -q "^odyssey-health-manager-network$"; then
        if docker network rm odyssey-health-manager-network 2>/dev/null; then
            echo "   ✅ Custom network removed"
        else
            echo "   ℹ️  Custom network still in use or already removed"
        fi
    else
        echo "   ℹ️  Custom network not found"
    fi
}

# Function to verify cleanup
verify_cleanup() {
    echo ""
    echo "🔍 Verifying cleanup..."
    
    # Check for running containers
    local running_containers=$(docker ps --filter "name=odyssey-health-manager" --format '{{.Names}}' | wc -l)
    
    if [ "$running_containers" -eq 0 ]; then
        echo "   ✅ No Odyssey Health Manager containers are running"
    else
        echo "   ⚠️  Some containers may still be running:"
        docker ps --filter "name=odyssey-health-manager" --format 'table {{.Names}}\t{{.Status}}'
    fi
    
    # Check for stopped containers
    local stopped_containers=$(docker ps -a --filter "name=odyssey-health-manager" --format '{{.Names}}' | wc -l)
    
    if [ "$stopped_containers" -eq 0 ]; then
        echo "   ✅ No Odyssey Health Manager containers exist"
    else
        echo "   ℹ️  Some stopped containers still exist (this is normal):"
        docker ps -a --filter "name=odyssey-health-manager" --format 'table {{.Names}}\t{{.Status}}'
    fi
}

# Execute shutdown sequence
stop_services

# Remove volumes if requested
remove_volumes

# Remove images if requested
remove_images

# Cleanup network
cleanup_network

# Verify cleanup
verify_cleanup

# Final status
echo ""
echo "✅ Odyssey Health Manager production services have been stopped!"
echo ""

if [ "$REMOVE_VOLUMES" = true ]; then
    echo "⚠️  Data volumes were removed - all data has been deleted"
fi

if [ "$REMOVE_IMAGES" = true ]; then
    echo "🗑️  Built images were removed"
fi

echo ""
echo "💡 To start services again: ./scripts/start-all-prod.sh"
echo "📋 To view any remaining containers: docker ps -a"
echo "🔍 To check Docker system usage: docker system df"
