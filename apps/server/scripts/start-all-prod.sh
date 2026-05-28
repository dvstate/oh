#!/bin/bash

# Odyssey Health - Start Production Environment
# This script starts all services in production mode with security and performance optimizations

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
    echo "Start Odyssey Health production environment with security and performance optimizations"
    echo ""
    echo "Options:"
    echo "  -s, --scale WORKERS  Scale health check workers (default: 3)"
    echo "  -e, --env-file FILE  Use specific environment file"
    echo "  -c, --check-env      Check environment variables before starting"
    echo "  -h, --help          Show this help message"
    echo ""
    echo "Environment Variables (optional):"
    echo "  ADMIN_BOOTSTRAP_TOKEN    Bootstrap token to allow one-time Manager access"
    echo "  BOOTSTRAP_TIMEOUT_HOURS  Hours until bootstrap token expires"
    echo "  INFLUXDB_TOKEN       InfluxDB authentication token"
    echo "  INFLUXDB_ADMIN_USER  InfluxDB admin username"
    echo "  INFLUXDB_ADMIN_PASSWORD  InfluxDB admin password"
    echo "  REDIS_DATA_PATH      Custom Redis data path"
    echo "  INFLUXDB_DATA_PATH   Custom InfluxDB data path"
    echo "  MANAGERS_CONFIG_FILE Path and filename to managers config file"
    echo "  PUBLISHERS_CONFIG_FILE Path and filename to publishers config file"
    echo ""
    echo "Examples:"
    echo "  $0                   Start production environment"
    echo "  $0 --scale 5         Start with 5 health check workers"
    echo "  $0 --check-env       Check environment variables first"
}

# Parse command line arguments
SCALE_WORKERS=3
ENV_FILE=""
CHECK_ENV=false

while [[ $# -gt 0 ]]; do
    case $1 in
        -s|--scale)
            SCALE_WORKERS="$2"
            shift 2
            ;;
        -e|--env-file)
            ENV_FILE="$2"
            shift 2
            ;;
        -c|--check-env)
            CHECK_ENV=true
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

# Validate scale workers parameter
if ! [[ "$SCALE_WORKERS" =~ ^[0-9]+$ ]] || [[ "$SCALE_WORKERS" -lt 1 ]]; then
    print_error "Scale workers must be a positive integer"
    exit 1
fi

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

# Check environment file if specified
if [[ -n "$ENV_FILE" ]]; then
    if [[ ! -f "$ENV_FILE" ]]; then
        print_error "Environment file not found: $ENV_FILE"
        exit 1
    fi
    export $(grep -v '^#' "$ENV_FILE" | xargs)
    print_status "Loaded environment from: $ENV_FILE"
fi

# Check environment variables if requested
if [[ "$CHECK_ENV" == true ]]; then
    print_status "Checking environment variables..."
    
    # Check for production secrets
    if [[ -z "$INFLUXDB_TOKEN" ]]; then
        print_warning "INFLUXDB_TOKEN not set - using default token"
    else
        print_success "INFLUXDB_TOKEN is configured"
    fi
    
    if [[ -z "$INFLUXDB_ADMIN_PASSWORD" ]]; then
        print_warning "INFLUXDB_ADMIN_PASSWORD not set - using default password"
    else
        print_success "INFLUXDB_ADMIN_PASSWORD is configured"
    fi
    
    # Check data paths
    if [[ -n "$REDIS_DATA_PATH" ]]; then
        if [[ ! -d "$REDIS_DATA_PATH" ]]; then
            print_error "Redis data path does not exist: $REDIS_DATA_PATH"
            exit 1
        fi
        print_success "Custom Redis data path: $REDIS_DATA_PATH"
    fi
    
    if [[ -n "$INFLUXDB_DATA_PATH" ]]; then
        if [[ ! -d "$INFLUXDB_DATA_PATH" ]]; then
            print_error "InfluxDB data path does not exist: $INFLUXDB_DATA_PATH"
            exit 1
        fi
        print_success "Custom InfluxDB data path: $INFLUXDB_DATA_PATH"
    fi
    
    echo ""
fi

print_status "Starting Odyssey Health Production Environment..."
echo ""

# Production safety check
print_warning "⚠️ PRODUCTION DEPLOYMENT WARNING ⚠️"
echo "This will start the production environment with:"
echo "  • Security hardening enabled"
echo "  • Resource limits enforced"
echo "  • $SCALE_WORKERS health check worker replicas"
echo "  • Production logging levels"
echo ""
read -p "Continue with production deployment? (y/N): " -n 1 -r
echo ""
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    print_status "Production deployment cancelled."
    exit 0
fi

# Stop any existing containers
print_status "Stopping any existing containers..."
docker compose -f docker-compose.yml -f docker-compose.prod.yml down >/dev/null 2>&1 || true

# Start services
print_status "Starting production services..."
if [[ "$SCALE_WORKERS" -ne 3 ]]; then
    print_status "Scaling health check workers to $SCALE_WORKERS replicas..."
    docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --scale health-check-worker=$SCALE_WORKERS
else
    docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
fi

# Wait for services to initialize
print_status "Waiting for services to initialize..."
sleep 10

# Check service status
print_status "Checking service status..."
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps

# Wait for health checks with longer timeout for production
print_status "Waiting for health checks to pass (this may take longer in production)..."
max_attempts=60  # Longer timeout for production
attempt=0

while [[ $attempt -lt $max_attempts ]]; do
    if docker compose -f docker-compose.yml -f docker-compose.prod.yml ps | grep -q "unhealthy"; then
        echo -n "."
        sleep 3
        ((attempt++))
    else
        break
    fi
done

echo ""

if [[ $attempt -eq $max_attempts ]]; then
    print_warning "Some services may still be starting up. Check logs if needed."
    print_status "You can check service health with:"
    echo "  docker compose -f docker-compose.yml -f docker-compose.prod.yml ps"
else
    print_success "All services are healthy!"
fi

# Display resource usage
print_status "Current resource usage:"
docker stats --no-stream --format "table {{.Container}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}"

# Display connection information
echo ""
print_success "🚀 Production Environment Started Successfully!"
echo ""
echo "Service Endpoints:"
echo "  • Odyssey Server API: http://localhost:8000"
echo "  • Odyssey Server Health: http://localhost:8000/system/health"
echo "  • Odyssey Server Docs: http://localhost:8000/docs"
echo ""
echo "Production Features:"
echo "  • Security hardening enabled"
echo "  • Resource limits enforced"
echo "  • Non-root user containers"
echo "  • Read-only filesystems"
echo "  • $SCALE_WORKERS health check worker replicas"
echo "  • Production logging (INFO level)"
echo ""
echo "Monitoring:"
echo "  • View logs: docker compose -f docker-compose.yml -f docker-compose.prod.yml logs -f"
echo "  • Resource usage: docker stats"
echo "  • Service status: docker compose -f docker-compose.yml -f docker-compose.prod.yml ps"
echo ""
echo "Management:"
echo "  • Stop services: ./scripts/stop-all-prod.sh"
echo "  • Scale workers: docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --scale health-check-worker=N"
echo ""

# Final health check
print_status "Performing final health check..."
if curl -f http://localhost:8000/system/health >/dev/null 2>&1; then
    print_success "✅ Odyssey Server is responding to health checks"
else
    print_warning "⚠️ Odyssey Server health check failed - service may still be starting"
fi

print_success "Production environment is running! 🎉"
print_warning "Remember to:"
echo "  • Monitor resource usage regularly"
echo "  • Set up log rotation for production"
echo "  • Configure backup procedures for data volumes"
echo "  • Review security settings periodically"
