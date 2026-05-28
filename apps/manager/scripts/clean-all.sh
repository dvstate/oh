#!/bin/bash

# clean-all.sh
# Removes all build artifacts and dependencies to simulate a fresh clone
# Usage: ./scripts/clean-all.sh [--cache]

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Parse arguments
CLEAN_CACHE=false
if [[ "$1" == "--cache" ]]; then
  CLEAN_CACHE=true
fi

echo -e "${BLUE}🧹 Cleaning all build artifacts and dependencies...${NC}"
echo ""

# Function to safely remove directory
safe_remove() {
  local dir=$1
  if [ -d "$dir" ]; then
    echo -e "${YELLOW}  Removing: $dir${NC}"
    rm -rf "$dir"
  fi
}

# Function to safely remove file
safe_remove_file() {
  local file=$1
  if [ -f "$file" ]; then
    echo -e "${YELLOW}  Removing: $file${NC}"
    rm -f "$file"
  fi
}

echo -e "${BLUE}📦 Cleaning node_modules directories...${NC}"
safe_remove "node_modules"
safe_remove "shared/node_modules"
safe_remove "services/frontend/node_modules"
safe_remove "services/backend/node_modules"
safe_remove "tests/node_modules"
echo ""

echo -e "${BLUE}🔨 Cleaning build artifacts...${NC}"
# Shared package
safe_remove "shared/dist"
safe_remove_file "shared/tsconfig.tsbuildinfo"

# Frontend
safe_remove "services/frontend/dist"
safe_remove "services/frontend/src/generated"
safe_remove_file "services/frontend/tsconfig.tsbuildinfo"

# Backend
safe_remove "services/backend/dist"
safe_remove_file "services/backend/tsconfig.tsbuildinfo"

# Coverage reports
safe_remove "coverage"
safe_remove "tests/coverage"
echo ""

# Note: package-lock.json files are NOT removed because:
# - They are committed to the repository
# - They ensure reproducible builds across environments
# - npm ci requires them to be present
if [ "$CLEAN_CACHE" = true ]; then
  echo -e "${BLUE}🗑️  Cleaning npm cache...${NC}"
  npm cache clean --force 2>/dev/null || true
  echo ""
fi

echo -e "${BLUE}🐳 Cleaning Docker build cache (optional)...${NC}"
echo -e "${YELLOW}  To clean Docker build cache, run:${NC}"
echo -e "${YELLOW}    docker builder prune -f${NC}"
echo -e "${YELLOW}  To clean all Docker data (images, containers, volumes), run:${NC}"
echo -e "${YELLOW}    docker system prune -a --volumes -f${NC}"
echo ""

echo -e "${GREEN}✅ Clean complete!${NC}"
echo ""
echo -e "${BLUE}Next step:${NC}"
echo -e "  Run: ${YELLOW}./scripts/test-clean-build.sh${NC} to validate builds"
echo ""
