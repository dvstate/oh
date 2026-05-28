"""
Log Buffer Module for capturing and exposing logs via API.

This module provides:
- LogEntry: Dataclass for structured log entries
- LogBufferHandler: Custom logging handler that captures logs to an in-memory ring buffer
- Global accessor functions for the log buffer handler

The handler uses a thread-safe circular buffer (deque) that automatically
drops oldest entries when the buffer is full, ensuring bounded memory usage.
"""

import logging
import threading
from collections import deque
from datetime import datetime, timezone
from typing import Optional, Dict, Any, List, Deque
from dataclasses import dataclass


@dataclass
class LogEntry:
    """
    Structured log entry representing a single log message.
    
    Attributes:
        timestamp: UTC timestamp when the log was created
        level: Log level (DEBUG, INFO, WARNING, ERROR, CRITICAL)
        logger_name: Name of the logger that created this entry
        message: The formatted log message
        module: Python module name where the log was generated
        function: Function name where the log was generated
        line_number: Line number in the source file
    """
    timestamp: datetime
    level: str
    logger_name: str
    message: str
    module: Optional[str] = None
    function: Optional[str] = None
    line_number: Optional[int] = None
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert LogEntry to dictionary for JSON serialization."""
        return {
            "timestamp": self.timestamp.isoformat() + "Z" if self.timestamp.tzinfo else self.timestamp.isoformat(),
            "level": self.level,
            "logger_name": self.logger_name,
            "message": self.message,
            "module": self.module,
            "function": self.function,
            "line_number": self.line_number
        }


class LogBufferHandler(logging.Handler):
    """
    Custom logging handler that captures log records to an in-memory ring buffer.
    
    This handler is designed to be added to the root logger to capture all log
    messages from the application. The buffer is implemented as a thread-safe
    deque with a maximum length, ensuring bounded memory usage.
    
    Usage:
        handler = LogBufferHandler(max_entries=10000)
        logging.getLogger().addHandler(handler)
    """
    
    def __init__(self, max_entries: int = 10000, min_level: str = "DEBUG"):
        """
        Initialize the LogBufferHandler.
        
        Args:
            max_entries: Maximum number of log entries to keep in buffer.
                        Oldest entries are automatically removed when limit is reached.
            min_level: Minimum log level to capture (DEBUG, INFO, WARNING, ERROR, CRITICAL)
        """
        super().__init__()
        
        self._max_entries = max_entries
        self._buffer: Deque[LogEntry] = deque(maxlen=max_entries)
        self._lock = threading.Lock()
        
        # Set the minimum level for this handler
        self.setLevel(getattr(logging, min_level.upper(), logging.DEBUG))
        
        # Statistics
        self._total_captured = 0
        self._level_counts: Dict[str, int] = {
            "DEBUG": 0,
            "INFO": 0,
            "WARNING": 0,
            "ERROR": 0,
            "CRITICAL": 0
        }
    
    def emit(self, record: logging.LogRecord) -> None:
        """
        Process a log record and add it to the buffer.
        
        This method is called automatically by Python's logging framework
        for every log message that meets the handler's level threshold.
        
        Args:
            record: The LogRecord to process
        """
        try:
            # Create structured LogEntry from LogRecord
            entry = LogEntry(
                timestamp=datetime.fromtimestamp(record.created, tz=timezone.utc),
                level=record.levelname,
                logger_name=record.name,
                message=record.getMessage(),
                module=record.module,
                function=record.funcName,
                line_number=record.lineno
            )
            
            with self._lock:
                self._buffer.append(entry)
                self._total_captured += 1
                
                # Update level counts
                if entry.level in self._level_counts:
                    self._level_counts[entry.level] += 1
            
        except Exception:
            # Don't let logging errors crash the application
            self.handleError(record)
    
    def get_logs(
        self,
        limit: int = 100,
        level: Optional[str] = None,
        since: Optional[datetime] = None,
        logger_name: Optional[str] = None,
        search: Optional[str] = None
    ) -> List[LogEntry]:
        """
        Retrieve logs from the buffer with optional filtering.
        
        Args:
            limit: Maximum number of entries to return
            level: Filter by log level (exact match)
            since: Filter for entries after this timestamp
            logger_name: Filter by logger name (substring match)
            search: Filter by message content (case-insensitive substring match)
            
        Returns:
            List of LogEntry objects matching the criteria (newest first)
        """
        with self._lock:
            entries = list(self._buffer)
        
        # Apply filters
        if level:
            level_upper = level.upper()
            entries = [e for e in entries if e.level == level_upper]
        
        if since:
            if since.tzinfo is None:
                since = since.replace(tzinfo=timezone.utc)
            entries = [e for e in entries if e.timestamp >= since]
        
        if logger_name:
            entries = [e for e in entries if logger_name in e.logger_name]
        
        if search:
            search_lower = search.lower()
            entries = [e for e in entries if search_lower in e.message.lower()]
        
        # Return newest first, limited
        return list(reversed(entries[-limit:]))
    
    def get_stats(self) -> Dict[str, Any]:
        """
        Get statistics about the log buffer.
        
        Returns:
            Dictionary containing buffer statistics
        """
        with self._lock:
            current_size = len(self._buffer)
            oldest = self._buffer[0].timestamp.isoformat() + "Z" if self._buffer else None
            newest = self._buffer[-1].timestamp.isoformat() + "Z" if self._buffer else None
            
            return {
                "buffer_size": self._max_entries,
                "current_entries": current_size,
                "total_captured": self._total_captured,
                "level_counts": dict(self._level_counts),
                "oldest_entry": oldest,
                "newest_entry": newest
            }
    
    def clear(self) -> int:
        """
        Clear all entries from the buffer.
        
        Returns:
            Number of cleared entries
        """
        with self._lock:
            cleared = len(self._buffer)
            self._buffer.clear()
            self._level_counts = {k: 0 for k in self._level_counts}
            return cleared


# Global handler instance
_log_buffer_handler: Optional[LogBufferHandler] = None


def initialize_log_buffer(max_entries: int = 10000, min_level: str = "DEBUG") -> LogBufferHandler:
    """
    Initialize and register the global log buffer handler.
    
    This should be called once during application startup.
    The handler will be added to the root logger to capture all log messages.
    
    Args:
        max_entries: Maximum number of log entries to keep
        min_level: Minimum log level to capture
        
    Returns:
        The initialized LogBufferHandler instance
    """
    global _log_buffer_handler
    
    if _log_buffer_handler is not None:
        return _log_buffer_handler
    
    _log_buffer_handler = LogBufferHandler(max_entries=max_entries, min_level=min_level)
    logging.getLogger().addHandler(_log_buffer_handler)
    
    logging.getLogger(__name__).info(
        f"Log buffer initialized: max_entries={max_entries}, min_level={min_level}"
    )
    
    return _log_buffer_handler


def get_log_buffer_handler() -> Optional[LogBufferHandler]:
    """
    Get the global log buffer handler instance.
    
    Returns:
        The LogBufferHandler instance, or None if not initialized
    """
    return _log_buffer_handler


def shutdown_log_buffer() -> None:
    """
    Shutdown and remove the global log buffer handler.
    """
    global _log_buffer_handler
    
    if _log_buffer_handler is not None:
        logging.getLogger().removeHandler(_log_buffer_handler)
        _log_buffer_handler.clear()
        _log_buffer_handler = None
