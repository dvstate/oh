#!/bin/bash

# Start all Odyssey Health Manager services in production mode using Docker Compose
# This script builds and starts all services with health monitoring

set -e

echo "🚀 Starting Odyssey Health Manager in Production Mode..."
echo ""

# Get the project root directory (parent of scripts directory)
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Pre-flight checks
echo "🔍 Running pre-flight checks..."

# Check if Docker is available
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed or not in PATH"
    echo "   Please install Docker and try again"
    exit 1
fi

# Check if Docker Compose is available
if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
    echo "❌ Docker Compose is not installed or not in PATH"
    echo "   Please install Docker Compose and try again"
    exit 1
fi

# Check if Docker daemon is running
if ! docker info &> /dev/null; then
    echo "❌ Docker daemon is not running"
    echo "   Please start Docker and try again"
    exit 1
fi

echo "   ✅ Docker and Docker Compose are available"
echo "   ✅ Docker daemon is running"

# Change to project root
cd "$PROJECT_ROOT"

# Check if docker-compose.yml exists
if [ ! -f "docker-compose.yml" ]; then
    echo "❌ docker-compose.yml not found in project root"
    exit 1
fi

echo "   ✅ docker-compose.yml found"
echo ""

# Function to check service health using direct endpoint checks
check_service_health() {
    local service_name=$1
    local health_url=""
    local max_attempts=30  # 2.5 minutes with 5-second intervals
    local attempt=1
    
    # Determine the health check URL based on service name
    # In production, all external access goes through nginx on port 6500
    case "$service_name" in
        "odyssey-health-manager-redis")
            # For Redis, use redis-cli ping (internal only)
            echo "   Checking $service_name health..."
            while [ $attempt -le $max_attempts ]; do
                if docker exec "$service_name" redis-cli ping >/dev/null 2>&1; then
                    echo "   ✅ $service_name is healthy"
                    return 0
                fi
                
                if [ $attempt -eq $max_attempts ]; then
                    echo "   ❌ $service_name failed to respond after $max_attempts attempts"
                    return 1
                fi
                
                echo "   ⏳ Waiting for $service_name... (attempt $attempt/$max_attempts)"
                sleep 5
                attempt=$((attempt + 1))
            done
            ;;
        "odyssey-health-manager-backend")
            # Backend is accessed via nginx proxy at /health
            health_url="http://localhost:6500/health"
            ;;
        "odyssey-health-manager-nginx")
            # Nginx serves frontend at root
            health_url="http://localhost:6500/"
            ;;
        *)
            echo "   ❌ Unknown service: $service_name"
            return 1
            ;;
    esac
    
    # For HTTP services, use curl
    if [ -n "$health_url" ]; then
        echo "   Checking $service_name health at $health_url..."
        while [ $attempt -le $max_attempts ]; do
            if curl -f -s "$health_url" >/dev/null 2>&1; then
                echo "   ✅ $service_name is healthy"
                return 0
            fi
            
            if [ $attempt -eq $max_attempts ]; then
                echo "   ❌ $service_name failed to respond after $max_attempts attempts"
                return 1
            fi
            
            echo "   ⏳ Waiting for $service_name... (attempt $attempt/$max_attempts)"
            sleep 5
            attempt=$((attempt + 1))
        done
    fi
}

# Function to cleanup on failure
cleanup_on_failure() {
    echo ""
    echo "🛑 Startup failed, cleaning up..."
    docker-compose down --timeout 30 2>/dev/null || true
    echo "✅ Cleanup complete"
    exit 1
}

# Set up cleanup trap
trap cleanup_on_failure ERR

echo "🏗️  Building and starting services..."
echo ""

# Build and start services in detached mode
docker-compose up --build -d

echo ""
echo "⏳ Waiting for all services to become healthy..."
echo ""

# Wait for each service to be healthy
echo "🔍 Verifying Redis..."
if check_service_health "odyssey-health-manager-redis"; then
    echo ""
else
    echo "❌ Redis failed to start properly"
    cleanup_on_failure
fi

echo "🔍 Verifying Backend..."
if check_service_health "odyssey-health-manager-backend"; then
    echo ""
else
    echo "❌ Backend failed to start properly"
    cleanup_on_failure
fi

echo "🔍 Verifying Nginx (Frontend)..."
if check_service_health "odyssey-health-manager-nginx"; then
    echo ""
else
    echo "❌ Nginx/Frontend failed to start properly"
    cleanup_on_failure
fi

# Final verification - check all containers are running
echo "🔍 Final verification..."
RUNNING_CONTAINERS=$(docker-compose ps --services --filter "status=running" | wc -l)
TOTAL_SERVICES=3

if [ "$RUNNING_CONTAINERS" -eq "$TOTAL_SERVICES" ]; then
    echo "   ✅ All $TOTAL_SERVICES services are running"
else
    echo "   ❌ Only $RUNNING_CONTAINERS out of $TOTAL_SERVICES services are running"
    cleanup_on_failure
fi

# All services are ready!
echo ""
echo "🎉 Odyssey Health Manager is running in production mode!"
echo ""
echo "   ✅ Application: http://localhost"
echo "   ✅ API:         http://localhost/api/*"
echo "   ✅ Health:      http://localhost/health"
echo ""
echo "📊 Service Status:"
docker-compose ps
echo ""
echo "💡 To stop all services: ./scripts/stop-all-prod.sh"
echo "📋 To view logs: docker-compose logs -f"
echo "🔍 To check status: docker-compose ps"
