#!/bin/bash

# Odyssey Health Server - Clean All Build Artifacts
# This script removes all build artifacts to simulate a fresh repository clone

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
    echo "Remove all build artifacts to simulate a fresh repository clone"
    echo ""
    echo "Options:"
    echo "  --docker         Also remove Docker images, containers, and volumes"
    echo "  -h, --help       Show this help message"
    echo ""
    echo "What gets cleaned:"
    echo "  • Python cache directories (__pycache__, *.pyc, *.pyo)"
    echo "  • Build artifacts (build/, dist/, *.egg-info/)"
    echo "  • Test artifacts (.pytest_cache/, .coverage, .tox/)"
    echo "  • Type checking cache (.mypy_cache/)"
    echo ""
    echo "What is preserved:"
    echo "  • Source code (services/, shared/, tests/)"
    echo "  • Configuration files (*.json, *.yml)"
    echo "  • Requirements files (requirements.txt)"
    echo "  • Git repository (.git/)"
    echo ""
    echo "Examples:"
    echo "  $0                    Clean build artifacts only"
    echo "  $0 --docker           Clean everything including Docker artifacts"
}

# Safe remove function for directories
safe_remove() {
    local pattern=$1
    local description=${2:-"$pattern"}
    
    if find . -type d -name "$pattern" 2>/dev/null | grep -q .; then
        print_status "Removing $description..."
        find . -type d -name "$pattern" -exec rm -rf {} + 2>/dev/null || true
        echo -e "  ${GREEN}✓${NC} Removed $description"
    fi
}

# Safe remove function for files
safe_remove_file() {
    local pattern=$1
    local description=${2:-"$pattern"}
    
    if find . -type f -name "$pattern" 2>/dev/null | grep -q .; then
        print_status "Removing $description..."
        find . -type f -name "$pattern" -delete 2>/dev/null || true
        echo -e "  ${GREEN}✓${NC} Removed $description"
    fi
}

# Parse command line arguments
CLEAN_DOCKER=false

while [[ $# -gt 0 ]]; do
    case $1 in
        --docker)
            CLEAN_DOCKER=true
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

# Navigate to project root (assuming script is in scripts/ directory)
cd "$(dirname "$0")/.."

print_status "🧹 Cleaning Odyssey Health Server build artifacts..."
echo ""

# Count initial items
initial_count=$(find . -type d \( -name "__pycache__" -o -name ".pytest_cache" -o -name "*.egg-info" -o -name "build" -o -name "dist" -o -name ".mypy_cache" -o -name ".tox" \) 2>/dev/null | wc -l)
print_status "Found $initial_count directories to clean"
echo ""

# Clean Python cache directories
echo -e "${BLUE}🐍 Cleaning Python cache files...${NC}"
safe_remove "__pycache__" "Python cache directories (__pycache__)"
safe_remove_file "*.pyc" "Python bytecode files (*.pyc)"
safe_remove_file "*.pyo" "Python optimized bytecode files (*.pyo)"
echo ""

# Clean build artifacts
echo -e "${BLUE}🔨 Cleaning build artifacts...${NC}"
safe_remove "build" "build directories"
safe_remove "dist" "distribution directories"
safe_remove "*.egg-info" "egg-info directories"
safe_remove ".eggs" "eggs directories"
echo ""

# Clean test and coverage artifacts
echo -e "${BLUE}🧪 Cleaning test and coverage artifacts...${NC}"
safe_remove ".pytest_cache" "pytest cache"
safe_remove_file ".coverage" "coverage reports"
safe_remove "coverage" "coverage directories"
safe_remove ".tox" "tox directories"
safe_remove "htmlcov" "HTML coverage reports"
echo ""

# Clean type checking cache
echo -e "${BLUE}🔍 Cleaning type checking cache...${NC}"
safe_remove ".mypy_cache" "mypy cache"
safe_remove ".ruff_cache" "ruff cache"
echo ""

# Clean Docker artifacts if requested
if [[ "$CLEAN_DOCKER" == true ]]; then
    echo -e "${BLUE}🐳 Cleaning Docker artifacts...${NC}"
    
    # Check if Docker is running
    if ! docker info >/dev/null 2>&1; then
        print_warning "Docker is not running. Skipping Docker cleanup."
    else
        # Remove odyssey-related containers
        print_status "Removing odyssey-related containers..."
        docker ps -a | grep -E "odyssey|health-check|influx" | awk '{print $1}' | xargs -r docker rm -f 2>/dev/null || true
        echo -e "  ${GREEN}✓${NC} Removed containers"
        
        # Remove odyssey-related images
        print_status "Removing odyssey-related images..."
        docker images | grep -E "odyssey|health-check|influx" | awk '{print $3}' | xargs -r docker rmi -f 2>/dev/null || true
        echo -e "  ${GREEN}✓${NC} Removed images"
        
        # Remove unused volumes (with confirmation)
        if docker volume ls | grep -q "odyssey"; then
            print_warning "Found odyssey-related volumes. These contain data!"
            read -p "Remove volumes? This will delete all data (y/N): " -n 1 -r
            echo
            if [[ $REPLY =~ ^[Yy]$ ]]; then
                docker volume ls | grep "odyssey" | awk '{print $2}' | xargs -r docker volume rm 2>/dev/null || true
                echo -e "  ${GREEN}✓${NC} Removed volumes"
            else
                print_status "Volumes preserved"
            fi
        fi
    fi
    echo ""
fi

# Count remaining items
final_count=$(find . -type d \( -name "__pycache__" -o -name ".pytest_cache" -o -name "*.egg-info" -o -name "build" -o -name "dist" -o -name ".mypy_cache" -o -name ".tox" \) 2>/dev/null | wc -l)

print_success "Cleanup complete!"
echo ""
echo "Cleanup Summary:"
echo "  • Directories cleaned: $((initial_count - final_count))"
echo "  • Source code: Preserved ✓"
echo "  • Configuration: Preserved ✓"
echo ""

if [[ "$CLEAN_DOCKER" == true ]]; then
    echo "Docker artifacts cleaned"
    echo ""
fi

print_status "Next steps:"
echo "  • Run ./scripts/test-clean-build.sh to validate builds"
echo "  • Or start development from the monorepo root: pnpm server:dev:all"
echo ""
