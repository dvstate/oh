"""
Version utilities for Odyssey Health Server.
Provides access to the build-time generated version string.
"""

import os
import logging

logger = logging.getLogger(__name__)

# Module-level cache for version
_VERSION_CACHE = None


def get_version() -> str:
    """
    Get the Odyssey Health Server version string.
    
    Version is generated at build time from git metadata and stored in VERSION file.
    Format examples:
    - 1.2.3                 # Clean release on tag
    - 1.2.3-5-g7a8b9c0      # 5 commits after tag 1.2.3
    - 1.2.3-5-g7a8b9c0-dirty  # With uncommitted changes
    - 0.0.0-dev-g7a8b9c0    # No tags found
    - 0.0.0-nogit           # No git available during build
    
    Returns:
        Version string
    """
    global _VERSION_CACHE
    
    # Return cached version if available
    if _VERSION_CACHE is not None:
        return _VERSION_CACHE
    
    # Try to read VERSION file from build-time generation
    version_file_paths = [
        '/app/VERSION',  # Docker container path
        'VERSION',       # Local development path
        os.path.join(os.path.dirname(__file__), '..', '..', 'VERSION')  # Relative path
    ]
    
    for version_path in version_file_paths:
        try:
            if os.path.exists(version_path):
                with open(version_path, 'r') as f:
                    version = f.read().strip()
                    if version:
                        _VERSION_CACHE = version
                        logger.info(f"Loaded version: {version} from {version_path}")
                        return version
        except Exception as e:
            logger.debug(f"Could not read version from {version_path}: {e}")
            continue
    
    # Fallback if no VERSION file found
    logger.warning("VERSION file not found, using fallback version")
    _VERSION_CACHE = "unknown"
    return _VERSION_CACHE


def clear_version_cache():
    """Clear the cached version. Mainly used for testing."""
    global _VERSION_CACHE
    _VERSION_CACHE = None
