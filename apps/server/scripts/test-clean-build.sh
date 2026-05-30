#!/bin/bash

# Odyssey Health Server - Test Clean Build
# This script validates that all Docker builds work correctly from a clean state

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
    echo "Validate that all Docker builds work correctly from a clean state"
    echo ""
    echo "Options:"
    echo "  -q, --quick      Skip individual service builds, only test compose"
    echo "  -h, --help       Show this help message"
    echo ""
    echo "What this script does:"
    echo "  1. Cleans all build artifacts (calls clean-all.sh)"
    echo "  2. Validates Docker build context"
    echo "  3. Builds all individual service Docker images"
    echo "  4. Tests Docker Compose build"
    echo "  5. Verifies all images were created"
    echo ""
    echo "Examples:"
    echo "  $0                Full validation (recommended before committing)"
    echo "  $0 --quick        Quick validation for local testing"
    echo ""
    echo "When to run this:"
    echo "  • Before committing changes to Dockerfiles"
    echo "  • After modifying requirements.txt files"
    echo "  • When changing shared/ module code"
    echo "  • When troubleshooting build issues"
}

# Parse command line arguments
QUICK_MODE=false
START_TIME=$(date +%s)

while [[ $# -gt 0 ]]; do
    case $1 in
        -q|--quick)
            QUICK_MODE=true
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
COMPOSE_FILES="-f docker-compose.yml -f docker-compose.dev.yml"

echo "=========================================="
echo "  Odyssey Health Server Build Validation"
echo "=========================================="
echo ""

if [[ "$QUICK_MODE" == true ]]; then
    print_warning "Running in QUICK mode (skipping individual service builds)"
    echo ""
fi

# Step 1: Clean all artifacts
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Step 1: Cleaning all build artifacts"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

step_start=$(date +%s)
./scripts/clean-all.sh
step_end=$(date +%s)
step_duration=$((step_end - step_start))

print_success "Cleaning complete (${step_duration}s)"
echo ""

# Step 2: Validate build context
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Step 2: Validating Docker build context"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

step_start=$(date +%s)

# Check for Python cache in build context
print_status "Checking for unwanted files in build context..."
cache_files=$(find . -type d -name "__pycache__" 2>/dev/null | wc -l)
if [[ $cache_files -gt 0 ]]; then
    print_error "Found $cache_files __pycache__ directories! Build context is not clean."
    exit 1
fi

# Check for large files that might slow down builds
print_status "Checking for large files..."
large_files=$(find . -type f -size +50M 2>/dev/null | grep -v ".git" | wc -l)
if [[ $large_files -gt 0 ]]; then
    print_warning "Found $large_files files larger than 50MB. Consider adding to .dockerignore"
    find . -type f -size +50M 2>/dev/null | grep -v ".git" | head -5
    echo ""
fi

step_end=$(date +%s)
step_duration=$((step_end - step_start))

print_success "Build context validation complete (${step_duration}s)"
echo ""

# Step 3: Build individual service images (unless quick mode)
if [[ "$QUICK_MODE" != true ]]; then
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    echo "Step 3: Building individual service images"
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    echo ""
    
    step_start=$(date +%s)
    
    # Define services to build
    services=(
        "services/odyssey-server/Dockerfile:odyssey-server-test"
        "services/health-check-worker/Dockerfile:health-check-worker-test"
        "services/influx-publisher/Dockerfile:influx-publisher-test"
        "services/system-health-monitor/Dockerfile:system-health-monitor-test"
    )
    
    failed_builds=()
    
    for service in "${services[@]}"; do
        IFS=':' read -r dockerfile image_name <<< "$service"
        
        print_status "Building $image_name from $dockerfile..."
        
        if docker build -f "$dockerfile" -t "$image_name" . >/dev/null 2>&1; then
            echo -e "  ${GREEN}✓${NC} $image_name built successfully"
        else
            print_error "Failed to build $image_name"
            echo ""
            print_status "Retrying with verbose output for debugging..."
            docker build -f "$dockerfile" -t "$image_name" .
            failed_builds+=("$image_name")
        fi
    done
    
    step_end=$(date +%s)
    step_duration=$((step_end - step_start))
    
    if [[ ${#failed_builds[@]} -gt 0 ]]; then
        echo ""
        print_error "Failed to build ${#failed_builds[@]} service(s): ${failed_builds[*]}"
        exit 1
    fi
    
    print_success "All individual service images built successfully (${step_duration}s)"
    echo ""
fi

# Step 4: Build with Docker Compose
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Step 4: Testing Docker Compose build"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

step_start=$(date +%s)

print_status "Building with docker compose (server development configuration)..."

if docker compose $COMPOSE_FILES build --no-cache >/dev/null 2>&1; then
    print_success "Docker Compose build successful"
else
    print_error "Docker Compose build failed"
    echo ""
    print_status "Retrying with verbose output for debugging..."
    docker compose $COMPOSE_FILES build --no-cache
    exit 1
fi

step_end=$(date +%s)
step_duration=$((step_end - step_start))

print_success "Docker Compose build complete (${step_duration}s)"
echo ""

# Step 5: Verify images
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Step 5: Verifying created images"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

print_status "Checking for odyssey-related Docker images..."
image_count=$(docker images | grep -E "odyssey|health-check|influx|system-health" | wc -l)

if [[ $image_count -gt 0 ]]; then
    echo ""
    docker images | grep -E "REPOSITORY|odyssey|health-check|influx|system-health" | head -10
    echo ""
    print_success "Found $image_count odyssey-related images"
else
    print_error "No odyssey-related images found!"
    exit 1
fi

echo ""

# Calculate total time
end_time=$(date +%s)
total_duration=$((end_time - START_TIME))
minutes=$((total_duration / 60))
seconds=$((total_duration % 60))

# Final summary
echo "=========================================="
echo "  Build Validation Summary"
echo "=========================================="
echo ""
echo "✓ All builds completed successfully!"
echo ""
echo "Validation checklist:"
echo "  ${GREEN}✓${NC} Build artifacts cleaned"
echo "  ${GREEN}✓${NC} Build context validated"
if [[ "$QUICK_MODE" != true ]]; then
    echo "  ${GREEN}✓${NC} Individual service images built"
fi
echo "  ${GREEN}✓${NC} Docker Compose build successful"
echo "  ${GREEN}✓${NC} All images verified"
echo ""
echo "Total time: ${minutes}m ${seconds}s"
echo ""

print_success "Build validation complete! Safe to commit."
echo ""
print_status "Next steps:"
echo "  • Commit your changes with confidence"
echo "  • Start development from the monorepo root: pnpm server:dev:all"
echo "  • Or start production: ./scripts/start-all-prod.sh"
echo ""
