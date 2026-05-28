#!/bin/bash
# Generate version string from git metadata
# Format: 1.2.3 or 1.2.3-5-g7a8b9c0 or 1.2.3-5-g7a8b9c0-dirty
# Note: Git tags are expected to be in format "0.0.0" without "v" prefix

set -e

# Check if git is available
if ! command -v git &> /dev/null; then
    echo "0.0.0-nogit"
    exit 0
fi

# Check if we're in a git repository
if ! git rev-parse --git-dir > /dev/null 2>&1; then
    echo "0.0.0-nogit"
    exit 0
fi

# Get the most recent tag
TAG=$(git describe --tags --abbrev=0 2>/dev/null || echo "")

if [ -z "$TAG" ]; then
    # No tags found, use initial development version
    COMMIT=$(git rev-parse --short=7 HEAD 2>/dev/null || echo "unknown")
    VERSION="0.0.0-dev-g${COMMIT}"
else
    # Get full git describe output
    DESCRIBE=$(git describe --tags --long --dirty 2>/dev/null || echo "")
    
    if [ -z "$DESCRIBE" ]; then
        # Fallback if describe fails
        VERSION="${TAG}"
    else
        # Parse git describe output: 1.2.3-5-g7a8b9c0-dirty
        VERSION="${DESCRIBE}"
        
        # If we're exactly on a tag (0 commits after), simplify to just the tag
        if echo "$VERSION" | grep -q "\-0\-g"; then
            # Check if dirty
            if git diff-index --quiet HEAD --; then
                VERSION="${TAG}"
            else
                VERSION="${TAG}-dirty"
            fi
        fi
    fi
fi

echo "${VERSION}"
