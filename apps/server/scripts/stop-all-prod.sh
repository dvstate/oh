#!/bin/bash

# Odyssey Health - Stop Production Environment
# This script stops all production services with safety checks and backup reminders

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
    echo "Stop Odyssey Health production environment with safety checks"
    echo ""
    echo "Options:"
    echo "  -f, --force          Force stop without confirmation"
    echo "  -g, --graceful       Graceful shutdown with longer timeout"
    echo "  -b, --backup-check   Check backup status before stopping"
    echo "  -s, --status         Show detailed status before stopping"
    echo "  -h, --help          Show this help message"
    echo ""
    echo "Safety Features:"
    echo "  • Confirmation prompt for production shutdown"
    echo "  • Data volume preservation by default"
    echo "  • Service health check before shutdown"
    echo "  • Backup reminder notifications"
    echo ""
    echo "Examples:"
    echo "  $0                   Stop production environment (with confirmation)"
    echo "  $0 --graceful        Stop with extended graceful shutdown"
    echo "  $0 --backup-check    Check backups before stopping"
    echo "  $0 --force           Stop without confirmation (use with caution)"
}

# Parse command line arguments
FORCE=false
GRACEFUL=false
BACKUP_CHECK=false
SHOW_STATUS=false

while [[ $# -gt 0 ]]; do
    case $1 in
        -f|--force)
            FORCE=true
            shift
            ;;
        -g|--graceful)
            GRACEFUL=true
            shift
            ;;
        -b|--backup-check)
            BACKUP_CHECK=true
            shift
            ;;
        -s|--status)
            SHOW_STATUS=true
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

# Check if required compose files exist
if [[ ! -f "docker-compose.yml" ]]; then
    print_error "docker-compose.yml not found in project root"
    exit 1
fi

if [[ ! -f "docker-compose.prod.yml" ]]; then
    print_error "docker-compose.prod.yml not found in project root"
    exit 1
fi

print_status "Stopping Odyssey Health Production Environment..."
echo ""

# Check if services are running
if ! docker compose -f docker-compose.yml -f docker-compose.prod.yml ps -q | grep -q .; then
    print_warning "No production services appear to be running."
    print_status "Nothing to stop."
    exit 0
fi

# Show current service status
print_status "Current production service status:"
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
echo ""

# Show detailed status if requested
if [[ "$SHOW_STATUS" == true ]]; then
    print_status "Detailed service information:"
    echo ""
    
    # Show resource usage
    print_status "Current resource usage:"
    docker stats --no-stream --format "table {{.Container}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}" 2>/dev/null || true
    echo ""
    
    # Show service health
    print_status "Service health status:"
    for service in odyssey-server redis influxdb; do
        if docker compose -f docker-compose.yml -f docker-compose.prod.yml ps $service | grep -q "healthy"; then
            print_success "$service: healthy"
        elif docker compose -f docker-compose.yml -f docker-compose.prod.yml ps $service | grep -q "unhealthy"; then
            print_warning "$service: unhealthy"
        else
            print_status "$service: no health check or not running"
        fi
    done
    echo ""
fi

# Backup check if requested
if [[ "$BACKUP_CHECK" == true ]]; then
    print_status "Checking backup status..."
    echo ""
    
    # Check if data volumes exist and show their size
    if docker volume ls | grep -q "redis_data"; then
        REDIS_SIZE=$(docker system df -v | grep redis_data | awk '{print $3}' || echo "unknown")
        print_status "Redis data volume size: $REDIS_SIZE"
    fi
    
    if docker volume ls | grep -q "influxdb_data"; then
        INFLUXDB_SIZE=$(docker system df -v | grep influxdb_data | awk '{print $3}' || echo "unknown")
        print_status "InfluxDB data volume size: $INFLUXDB_SIZE"
    fi
    
    echo ""
    print_warning "📋 Backup Checklist:"
    echo "  • Have you backed up Redis data recently?"
    echo "  • Have you backed up InfluxDB data recently?"
    echo "  • Are your backup procedures tested and verified?"
    echo "  • Do you have a recovery plan documented?"
    echo ""
    
    if [[ "$FORCE" == false ]]; then
        read -p "Have you completed backup verification? (y/N): " -n 1 -r
        echo ""
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            print_status "Production shutdown cancelled for backup verification."
            echo ""
            print_status "Backup commands:"
            echo "  • Redis: docker exec <redis_container> redis-cli BGSAVE"
            echo "  • InfluxDB: docker exec <influxdb_container> influx backup /backup"
            exit 0
        fi
    fi
fi

# Production safety confirmation
if [[ "$FORCE" == false ]]; then
    print_warning "⚠️  PRODUCTION SHUTDOWN WARNING ⚠️"
    echo "This will stop the production Odyssey Health system:"
    echo ""
    echo "Impact:"
    echo "  • All API endpoints will become unavailable"
    echo "  • Real-time sensor data ingestion will stop"
    echo "  • Health check processing will halt"
    echo "  • WebSocket connections will be terminated"
    echo "  • InfluxDB time-series data ingestion will stop"
    echo ""
    echo "Data Safety:"
    echo "  • Data volumes will be preserved"
    echo "  • No data will be lost during shutdown"
    echo "  • Services can be restarted with existing data"
    echo ""
    
    # Show current connections/activity if possible
    if curl -s http://localhost:8000/system/health >/dev/null 2>&1; then
        print_status "System is currently responding to health checks"
    fi
    
    echo ""
    read -p "Continue with production shutdown? (y/N): " -n 1 -r
    echo ""
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        print_status "Production shutdown cancelled."
        exit 0
    fi
fi

# Graceful shutdown preparation
if [[ "$GRACEFUL" == true ]]; then
    print_status "Initiating graceful shutdown sequence..."
    
    # Try to notify the system about impending shutdown
    if curl -s http://localhost:8000/system/health >/dev/null 2>&1; then
        print_status "System is responding - allowing time for graceful shutdown"
        
        # Give services time to finish current operations
        print_status "Waiting for current operations to complete (30 seconds)..."
        sleep 30
    fi
fi

# Stop services
print_status "Stopping production services..."
if [[ "$GRACEFUL" == true ]]; then
    # Graceful stop with longer timeout
    docker compose -f docker-compose.yml -f docker-compose.prod.yml stop -t 60
    docker compose -f docker-compose.yml -f docker-compose.prod.yml down
else
    # Standard stop
    docker compose -f docker-compose.yml -f docker-compose.prod.yml down
fi

print_success "Production services stopped successfully"

# Verify all containers are stopped
print_status "Verifying all services are stopped..."
RUNNING_CONTAINERS=$(docker compose -f docker-compose.yml -f docker-compose.prod.yml ps -q 2>/dev/null || true)
if [[ -n "$RUNNING_CONTAINERS" ]]; then
    print_warning "Some containers may still be running:"
    docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
else
    print_success "All production services confirmed stopped"
fi

# Show final status
echo ""
print_success "Production Environment Stopped Successfully!"
echo ""

# Show what was preserved
echo "Data Preservation:"
echo "  • ✅ Redis data volume preserved"
echo "  • ✅ InfluxDB data volume preserved"
echo "  • ✅ All sensor data and configurations intact"
echo "  • ✅ Authentication data preserved"
echo ""

# Show restart information
echo "To Restart Production Environment:"
echo "  • Standard restart: ./scripts/start-all-prod.sh"
echo "  • With scaling: ./scripts/start-all-prod.sh --scale 5"
echo "  • With env check: ./scripts/start-all-prod.sh --check-env"
echo ""

# Show monitoring information
echo "Post-Shutdown Monitoring:"
echo "  • Check Docker resources: docker system df"
echo "  • View stopped containers: docker ps -a"
echo "  • Check data volumes: docker volume ls"
echo ""

# Show maintenance suggestions
print_status "🔧 Maintenance Opportunities:"
echo "  • This is a good time to:"
echo "    - Update Docker images"
echo "    - Review and rotate secrets"
echo "    - Perform system maintenance"
echo "    - Verify backup integrity"
echo "    - Review logs for any issues"
echo ""

# Final reminders
print_warning "Important Reminders:"
echo "  • Data volumes are preserved and safe"
echo "  • System can be restarted at any time"
echo "  • Consider scheduling regular maintenance windows"
echo "  • Monitor system resources after restart"
echo "  • Update monitoring systems about the downtime"
echo ""

print_success "Production environment shutdown complete!"
print_status "System is ready for maintenance or restart as needed."
