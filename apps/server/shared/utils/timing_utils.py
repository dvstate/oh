"""
Timing utility functions for performance measurement.
Provides decorators and functions for measuring execution time.
"""

import time
import asyncio
from typing import Tuple, Any, Callable


def time_function(func: Callable) -> Callable:
    """
    Decorator to time function execution.
    Returns execution time in milliseconds.
    """
    def wrapper(*args, **kwargs):
        start_time = time.time()
        result = func(*args, **kwargs)
        end_time = time.time()
        execution_time_ms = (end_time - start_time) * 1000
        return result, execution_time_ms
    return wrapper


async def time_async_function(func: Callable, *args, **kwargs) -> Tuple[Any, float]:
    """
    Time an async function execution.
    Returns (result, execution_time_ms).
    """
    start_time = time.time()
    result = await func(*args, **kwargs)
    end_time = time.time()
    execution_time_ms = (end_time - start_time) * 1000
    return result, execution_time_ms
