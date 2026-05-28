"""
Shared components for the Odyssey Health system.
Provides models, utilities, and infrastructure components used across all services.
"""

# Core infrastructure
from .core import ConfigManager, RedisManager, PerformanceTracker

# Utilities
from .utils import (
    utc_now, utc_now_iso, datetime_to_iso_z, calculate_network_latency,
    time_function, time_async_function, setup_logging
)

# Authentication and authorization
from .auth import PublisherManager, ManagerManager

# Data models (keep existing import)
from .models import *

# Custom exceptions
from .exceptions import *

# Backward compatibility - maintain existing imports
# This allows existing code to continue working while we update imports
from .core.config import ConfigManager
from .core.redis_manager import RedisManager
from .core.performance import PerformanceTracker
from .utils.datetime_utils import utc_now, utc_now_iso, datetime_to_iso_z, calculate_network_latency
from .utils.timing_utils import time_function, time_async_function
from .utils.logging_utils import setup_logging
from .auth.publisher_manager import PublisherManager
from .auth.manager_manager import ManagerManager

__all__ = [
    # Core infrastructure
    "ConfigManager",
    "RedisManager", 
    "PerformanceTracker",
    
    # Utilities
    "utc_now",
    "utc_now_iso", 
    "datetime_to_iso_z",
    "calculate_network_latency",
    "time_function",
    "time_async_function",
    "setup_logging",
    
    # Authentication
    "PublisherManager",
    "ManagerManager",
]
