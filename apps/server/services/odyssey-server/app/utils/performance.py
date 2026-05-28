"""
Performance tracking utilities for Odyssey Server.
Provides performance monitoring and metrics collection.
"""

from typing import Optional

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..'))

from shared.core import PerformanceTracker


# Global performance tracker instance
performance_tracker = PerformanceTracker()


def get_performance_tracker() -> PerformanceTracker:
    """Dependency to get the performance tracker instance."""
    return performance_tracker
