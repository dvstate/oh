#!/bin/bash

# This script validates that the shared package has been built correctly

set -e

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SHARED_DIST="$PROJECT_ROOT/shared/dist"

echo "Validating shared package build..."

# Check if dist directory exists
if [ ! -d "$SHARED_DIST" ]; then
    echo "❌ Error: shared/dist directory does not exist"
    echo "   Run: cd shared && npm run build"
    exit 1
fi

# Required directories that must exist
REQUIRED_DIRS=(
    "active-mission"
    "auth" 
    "common"
    "health"
    "missions"
    "user-settings"
    "util"
)

# Check each required directory
MISSING_DIRS=()
for dir in "${REQUIRED_DIRS[@]}"; do
    if [ ! -d "$SHARED_DIST/$dir" ]; then
        MISSING_DIRS+=("$dir")
    fi
done

# Report results
if [ ${#MISSING_DIRS[@]} -gt 0 ]; then
    echo "❌ Error: Missing directories in shared/dist:"
    for dir in "${MISSING_DIRS[@]}"; do
        echo "   - $dir"
    done
    echo ""
    echo "   To fix, run: cd shared && npm run build"
    exit 1
fi

# Check for critical files
CRITICAL_FILES=(
    "common/validation.schema.js"
    "auth/user.schema.js"
    "index.js"
)

MISSING_FILES=()
for file in "${CRITICAL_FILES[@]}"; do
    if [ ! -f "$SHARED_DIST/$file" ]; then
        MISSING_FILES+=("$file")
    fi
done

if [ ${#MISSING_FILES[@]} -gt 0 ]; then
    echo "❌ Error: Missing critical files in shared/dist:"
    for file in "${MISSING_FILES[@]}"; do
        echo "   - $file"
    done
    echo ""
    echo "   To fix, run: cd shared && npm run build"
    exit 1
fi

echo "✅ Shared package build is valid"
echo "   All required directories: ✓"
echo "   All critical files: ✓"
