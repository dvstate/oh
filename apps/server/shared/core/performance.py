"""
Performance tracking utilities for self-health monitoring.
Tracks metrics in memory using circular buffers to prevent unbounded memory growth.
"""

from datetime import datetime, timezone
from typing import Dict, Any
from collections import deque


def utc_now() -> datetime:
    """Get current UTC datetime with timezone info"""
    return datetime.now(timezone.utc)


class PerformanceTracker:
    """
    Tracks performance metrics in memory for self-health monitoring.
    Uses circular buffers to maintain recent metrics without unbounded memory growth.
    """
    
    def __init__(self, max_samples: int = 10000):
        self.max_samples = max_samples
        self.request_times = deque(maxlen=max_samples)
        self.network_latencies = deque(maxlen=max_samples)
        self.websocket_latencies = deque(maxlen=max_samples)
        
    def record_request_time(self, processing_time_ms: float):
        """Record request processing time"""
        self.request_times.append({
            'time': processing_time_ms,
            'timestamp': utc_now()
        })
        
    def record_network_latency(self, latency_ms: float):
        """Record network latency"""
        self.network_latencies.append({
            'latency': latency_ms,
            'timestamp': utc_now()
        })
        
    def record_websocket_latency(self, latency_ms: float):
        """Record WebSocket round-trip latency"""
        self.websocket_latencies.append({
            'latency': latency_ms,
            'timestamp': utc_now()
        })
        
    def get_recent_metrics(self, seconds: int = 60) -> Dict[str, Any]:
        """Get metrics from the last N seconds"""
        cutoff = utc_now().timestamp() - seconds
        
        recent_requests = [m for m in self.request_times 
                          if m['timestamp'].timestamp() > cutoff]
        recent_network = [m for m in self.network_latencies 
                         if m['timestamp'].timestamp() > cutoff]
        recent_websocket = [m for m in self.websocket_latencies 
                           if m['timestamp'].timestamp() > cutoff]
        
        return {
            'request_processing': {
                'count': len(recent_requests),
                'avg_ms': sum(m['time'] for m in recent_requests) / len(recent_requests) if recent_requests else 0,
                'max_ms': max((m['time'] for m in recent_requests), default=0),
                'min_ms': min((m['time'] for m in recent_requests), default=0)
            },
            'network_latency': {
                'count': len(recent_network),
                'avg_ms': sum(m['latency'] for m in recent_network) / len(recent_network) if recent_network else 0,
                'max_ms': max((m['latency'] for m in recent_network), default=0),
                'min_ms': min((m['latency'] for m in recent_network), default=0)
            },
            'websocket_latency': {
                'count': len(recent_websocket),
                'avg_ms': sum(m['latency'] for m in recent_websocket) / len(recent_websocket) if recent_websocket else 0,
                'max_ms': max((m['latency'] for m in recent_websocket), default=0),
                'min_ms': min((m['latency'] for m in recent_websocket), default=0)
            }
        }
