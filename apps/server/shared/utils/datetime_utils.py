"""
DateTime utility functions for the Odyssey Health system.
Provides consistent UTC timestamp handling across all services.
"""

from datetime import datetime, timezone


def utc_now() -> datetime:
    """
    Get current UTC datetime with timezone info.
    Ensures consistent UTC timestamp generation across the system.
    """
    return datetime.now(timezone.utc)


def utc_now_iso() -> str:
    """
    Get current UTC datetime in ISO format with 'Z' suffix (Zulu timezone).
    This ensures all timestamps are consistently formatted as Zulu time.
    
    Returns:
        ISO formatted timestamp string with 'Z' suffix (e.g., "2025-08-21T08:15:30.123456Z")
    """
    return datetime.now(timezone.utc).isoformat().replace('+00:00', 'Z')


def datetime_to_iso_z(dt: datetime) -> str:
    """
    Convert datetime to ISO format with 'Z' suffix.
    Handles both timezone-aware and naive datetimes (assumes naive is UTC).
    
    Args:
        dt: datetime object to convert
        
    Returns:
        ISO formatted timestamp string with 'Z' suffix
    """
    if dt.tzinfo is None:
        # Assume naive datetime is UTC
        dt = dt.replace(tzinfo=timezone.utc)
    elif dt.tzinfo != timezone.utc:
        # Convert to UTC if not already
        dt = dt.astimezone(timezone.utc)
    
    return dt.isoformat().replace('+00:00', 'Z')


def calculate_network_latency(sensor_timestamp: datetime, server_timestamp: datetime) -> float:
    """
    Calculate network latency between sensor data timestamp and server receive time.
    Assumes system clocks are synchronized.
    
    Args:
        sensor_timestamp: When the sensor data was collected
        server_timestamp: When the server received the data
        
    Returns:
        Latency in milliseconds
    """
    # Ensure both timestamps are timezone-aware
    if sensor_timestamp.tzinfo is None:
        sensor_timestamp = sensor_timestamp.replace(tzinfo=timezone.utc)
    if server_timestamp.tzinfo is None:
        server_timestamp = server_timestamp.replace(tzinfo=timezone.utc)
        
    latency_seconds = (server_timestamp - sensor_timestamp).total_seconds()
    return abs(latency_seconds * 1000)  # Convert to milliseconds
