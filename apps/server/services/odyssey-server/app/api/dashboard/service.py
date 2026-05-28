"""
Dashboard service for Odyssey Server.
Provides aggregated status data and sensor activity tracking.
"""

import json
import logging
import os
import platform
import time
from collections import OrderedDict
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import psutil

import sys
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))

from shared.core.redis_manager import RedisManager
from shared.services import SensorQueueService
from shared.utils.logging_utils import setup_logging
from shared.utils.log_buffer import get_log_buffer_handler
from app.core.config import settings
from app.core.dependencies import get_server_version
from app.api.websocket.manager import get_websocket_manager
from app.utils.performance import get_performance_tracker


logger = setup_logging("dashboard-service")


def utc_now() -> datetime:
    """Get current UTC datetime with timezone info"""
    return datetime.now(timezone.utc)


class SensorActivityTracker:
    """
    Lightweight in-memory tracker for recent sensor activity.
    Records which sensors have been seen, their last publish time,
    and basic throughput counts. Uses an OrderedDict with a max size
    to prevent unbounded memory growth.
    """

    def __init__(self, max_sensors: int = 500):
        self.max_sensors = max_sensors
        self._sensors: OrderedDict[str, Dict[str, Any]] = OrderedDict()
        self._total_received: int = 0
        self._start_time: datetime = utc_now()

    @staticmethod
    def _format_utc(dt: datetime) -> str:
        """Format a UTC datetime to a clean ISO 8601 string with Z suffix."""
        return dt.strftime("%Y-%m-%dT%H:%M:%S.%fZ")

    def record_sensor(self, sensor_id: str, publisher_id: Optional[str] = None) -> None:
        """Record that a sensor data point was received."""
        self._total_received += 1
        now = utc_now()
        now_str = self._format_utc(now)

        if sensor_id in self._sensors:
            entry = self._sensors[sensor_id]
            entry["count"] += 1
            entry["last_seen"] = now_str
            if publisher_id:
                entry["publisher_id"] = publisher_id
            # Move to end (most recently seen)
            self._sensors.move_to_end(sensor_id)
        else:
            # Evict oldest if at capacity
            if len(self._sensors) >= self.max_sensors:
                self._sensors.popitem(last=False)

            self._sensors[sensor_id] = {
                "sensor_id": sensor_id,
                "first_seen": now_str,
                "last_seen": now_str,
                "count": 1,
                "publisher_id": publisher_id,
            }

    def get_recent_sensors(self, limit: int = 50) -> List[Dict[str, Any]]:
        """Get the most recently active sensors (newest first)."""
        sensors = list(reversed(self._sensors.values()))
        return sensors[:limit]

    def get_summary(self) -> Dict[str, Any]:
        """Get a summary of sensor activity."""
        now = utc_now()
        uptime_seconds = (now - self._start_time).total_seconds()
        avg_rate = self._total_received / uptime_seconds if uptime_seconds > 0 else 0

        return {
            "unique_sensors": len(self._sensors),
            "total_received": self._total_received,
            "avg_rate_per_second": round(avg_rate, 2),
            "tracking_since": self._format_utc(self._start_time),
        }


# Global singleton
_sensor_activity_tracker: Optional[SensorActivityTracker] = None


def get_sensor_activity_tracker() -> SensorActivityTracker:
    """Get or create the global sensor activity tracker."""
    global _sensor_activity_tracker
    if _sensor_activity_tracker is None:
        _sensor_activity_tracker = SensorActivityTracker()
    return _sensor_activity_tracker


class DashboardService:
    """
    Aggregates data from multiple sources to produce a single
    consolidated status payload for the dashboard UI.
    """

    def __init__(self, redis_manager: RedisManager):
        self.redis_manager = redis_manager
        self.redis_client = redis_manager.redis_client
        self.sensor_queue_service = SensorQueueService(redis_manager)

        # Keep a persistent Process handle so cpu_percent() can track
        # deltas between calls.  The first call primes the baseline;
        # subsequent calls (from the 5-second dashboard poll) return
        # real values.
        try:
            self._process = psutil.Process()
            self._process.cpu_percent()  # prime — always returns 0.0
        except Exception:
            self._process = None

    async def get_aggregated_status(self) -> Dict[str, Any]:
        """
        Build the full aggregated status response.
        Pulls from system health, performance metrics, Redis,
        active missions, alerts, websocket connections, config, and logs.
        """
        result = {}

        # 1. Server identity
        result["server"] = await self._get_server_info()

        # 2. Stack health (from system-health-monitor via Redis)
        result["stack_health"] = await self._get_stack_health()

        # 3. Performance metrics
        result["performance"] = self._get_performance_metrics()

        # 4. Sensor data pipeline
        result["pipeline"] = await self._get_pipeline_status()

        # 5. Active missions
        result["missions"] = await self._get_active_missions()

        # 6. Alert summary
        result["alerts"] = await self._get_alert_summary()

        # 7. WebSocket connections
        result["websocket"] = self._get_websocket_info()

        # 8. Sensor activity summary
        result["sensor_activity"] = get_sensor_activity_tracker().get_summary()

        # 9. Configuration overview
        result["config"] = self._get_config_overview()

        # 10. Log summary
        result["logs"] = self._get_log_summary()

        # 11. Resource usage
        result["resources"] = self._get_resource_usage()

        result["timestamp"] = utc_now().isoformat() + "Z"

        return result

    # -----------------------------------------------------------------
    # Private helpers
    # -----------------------------------------------------------------

    async def _get_server_info(self) -> Dict[str, Any]:
        """Server identity, version, uptime."""
        try:
            process = psutil.Process()
            create_time = datetime.fromtimestamp(
                process.create_time(), tz=timezone.utc
            )
            uptime_seconds = int((utc_now() - create_time).total_seconds())
        except Exception:
            create_time = None
            uptime_seconds = 0

        return {
            "id": settings.server_id,
            "version": get_server_version(),
            "uptime_seconds": uptime_seconds,
            "startup_time": create_time.isoformat() + "Z" if create_time else None,
            "python_version": f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}",
            "platform": platform.system(),
        }

    async def _get_stack_health(self) -> Dict[str, Any]:
        """Read system health status published by system-health-monitor."""
        try:
            health_json = await self.redis_client.get("system:health:status")
            if health_json:
                data = json.loads(health_json)
                return {
                    "status": data.get("status", "unknown"),
                    "messages": data.get("messages", []),
                    "last_checked": data.get("lastChecked"),
                }
            else:
                return {
                    "status": "unknown",
                    "messages": ["Health monitor data not available"],
                    "last_checked": None,
                }
        except Exception as e:
            logger.error(f"Failed to get stack health: {e}")
            return {
                "status": "error",
                "messages": [f"Error: {str(e)}"],
                "last_checked": None,
            }

    def _get_performance_metrics(self) -> Dict[str, Any]:
        """Pull from the in-memory performance tracker."""
        try:
            tracker = get_performance_tracker()
            return tracker.get_recent_metrics(seconds=60)
        except Exception as e:
            logger.error(f"Failed to get performance metrics: {e}")
            return {}

    async def _get_pipeline_status(self) -> Dict[str, Any]:
        """Sensor queue depth and health."""
        try:
            queue_length = await self.sensor_queue_service.get_queue_length()

            queue_health = "healthy"
            if queue_length > 50000:
                queue_health = "critical"
            elif queue_length > 10000:
                queue_health = "warning"
            elif queue_length > 1000:
                queue_health = "elevated"

            return {
                "queue_length": queue_length,
                "queue_health": queue_health,
            }
        except Exception as e:
            logger.error(f"Failed to get pipeline status: {e}")
            return {"queue_length": -1, "queue_health": "error"}

    async def _get_active_missions(self) -> List[Dict[str, Any]]:
        """List active missions from Redis."""
        missions = []
        try:
            keys = await self.redis_client.keys("active_mission:*")
            for key in keys:
                try:
                    parts = key.replace("active_mission:", "").split(":")
                    if len(parts) != 2:
                        continue
                    manager_id, user_id = parts
                    mission_json = await self.redis_client.get(key)
                    if not mission_json:
                        continue
                    mission_data = json.loads(mission_json)
                    mission_id = mission_data.get("missionId", "unknown")

                    # Get health check and alert definition counts from the stored mission data
                    mission_obj = mission_data.get("mission", {})
                    health_checks = mission_obj.get("healthChecks", [])
                    alert_rules = mission_obj.get("alerts", [])

                    # Count health check results that have been computed
                    hc_result_pattern = f"health_check:{manager_id}:{user_id}:{mission_id}:*"
                    hc_result_keys = await self.redis_client.keys(hc_result_pattern)

                    # Count active alerts that have been triggered
                    alert_pattern = f"alert:active:{manager_id}:{user_id}:{mission_id}:*"
                    alert_keys = await self.redis_client.keys(alert_pattern)

                    missions.append({
                        "manager_id": manager_id,
                        "user_id": user_id,
                        "mission_id": mission_id,
                        "mission_name": mission_obj.get("name", mission_id),
                        "health_check_count": len(health_checks),
                        "health_check_results_count": len(hc_result_keys),
                        "alert_rule_count": len(alert_rules),
                        "active_alert_count": len(alert_keys),
                        "activated_at": mission_data.get("activatedAt"),
                    })
                except Exception:
                    continue
        except Exception as e:
            logger.error(f"Failed to get active missions: {e}")
        return missions

    async def _get_alert_summary(self) -> Dict[str, Any]:
        """Aggregate alert counts by severity across all missions."""
        summary = {
            "total": 0,
            "by_severity": {
                "Emergency": 0,
                "Critical": 0,
                "Warning": 0,
                "Info": 0,
            },
        }
        try:
            keys = await self.redis_client.keys("alert:active:*")
            for key in keys:
                try:
                    alert_json = await self.redis_client.get(key)
                    if alert_json:
                        alert_data = json.loads(alert_json)
                        severity = alert_data.get("severity", "Info")
                        summary["total"] += 1
                        if severity in summary["by_severity"]:
                            summary["by_severity"][severity] += 1
                except Exception:
                    continue
        except Exception as e:
            logger.error(f"Failed to get alert summary: {e}")
        return summary

    def _get_websocket_info(self) -> Dict[str, Any]:
        """Active WebSocket subscriber count."""
        try:
            ws_manager = get_websocket_manager()
            return {
                "active_connections": ws_manager.get_connection_count(),
            }
        except Exception as e:
            logger.error(f"Failed to get WebSocket info: {e}")
            return {"active_connections": 0}

    def _get_config_overview(self) -> Dict[str, Any]:
        """Key configuration settings."""
        return {
            "publisher_security_enabled": settings.publisher_security_enabled,
            "devtools_enabled": settings.devtools_enabled,
            "log_buffer_enabled": settings.log_buffer_enabled,
            "max_websocket_connections": settings.max_websocket_connections,
            "publisher_config_file": settings.publisher_config_file,
            "publishers_file_exists": os.path.exists(settings.publisher_config_file),
            "managers_config_file": settings.managers_config_file,
            "managers_file_exists": os.path.exists(settings.managers_config_file),
        }

    def _get_log_summary(self) -> Dict[str, Any]:
        """Summary of recent log entries."""
        try:
            handler = get_log_buffer_handler()
            if handler is None:
                return {"enabled": False}
            stats = handler.get_stats()
            return {
                "enabled": True,
                "total_entries": stats.get("current_entries", 0),
                "by_level": stats.get("level_counts", {}),
            }
        except Exception as e:
            logger.error(f"Failed to get log summary: {e}")
            return {"enabled": False, "error": str(e)}

    async def get_queue_inspection_data(
        self, offset: int = 0, count: int = 50
    ) -> Dict[str, Any]:
        """
        Build a detailed queue inspection payload.
        Includes queue length, age of oldest/newest items, and a page of items.
        """
        queue_length = await self.sensor_queue_service.get_queue_length()

        # Get oldest item (rightmost in list = index -1)
        oldest = await self.sensor_queue_service.get_oldest_item()
        oldest_info = None
        if oldest:
            oldest_info = {
                "SensorId": oldest.SensorId,
                "Time": oldest.Time.isoformat() if oldest.Time else None,
                "Tags": oldest.Tags,
                "Fields": oldest.Fields,
            }

        # Get a page of items (newest first)
        items = await self.sensor_queue_service.peek_queue_items(
            offset=offset, count=count
        )

        return {
            "queue_length": queue_length,
            "oldest_item": oldest_info,
            "page_offset": offset,
            "page_count": len(items),
            "items": items,
            "timestamp": utc_now().isoformat() + "Z",
        }

    async def clear_queue(self) -> Dict[str, Any]:
        """Clear the sensor data queue and return the number of items removed."""
        cleared = await self.sensor_queue_service.clear_queue()
        return {
            "cleared": cleared,
            "timestamp": utc_now().isoformat() + "Z",
        }

    def _get_resource_usage(self) -> Dict[str, Any]:
        """Server process resource usage."""
        try:
            proc = self._process or psutil.Process()
            mem = proc.memory_info()
            return {
                "memory_rss_mb": round(mem.rss / 1024 / 1024, 1),
                "memory_vms_mb": round(mem.vms / 1024 / 1024, 1),
                "cpu_percent": proc.cpu_percent(),
                "thread_count": proc.num_threads(),
            }
        except Exception as e:
            logger.error(f"Failed to get resource usage: {e}")
            return {}

    async def get_health_checks_inspection_data(self) -> Dict[str, Any]:
        """
        Build a detailed health check inspection payload.
        Merges health check definitions from active missions with
        computed results from Redis to show execution status.
        """
        missions_data = []

        try:
            keys = await self.redis_client.keys("active_mission:*")

            for key in keys:
                try:
                    parts = key.replace("active_mission:", "").split(":")
                    if len(parts) != 2:
                        continue
                    manager_id, user_id = parts
                    mission_json = await self.redis_client.get(key)
                    if not mission_json:
                        continue

                    mission_data = json.loads(mission_json)
                    mission_id = mission_data.get("missionId", "unknown")
                    mission_obj = mission_data.get("mission", {})
                    health_check_defs = mission_obj.get("healthChecks", [])
                    alert_rule_defs = mission_obj.get("alerts", [])

                    # Fetch all computed results for this mission
                    hc_result_pattern = f"health_check:{manager_id}:{user_id}:{mission_id}:*"
                    hc_result_keys = await self.redis_client.keys(hc_result_pattern)
                    results_map: Dict[str, Dict[str, Any]] = {}
                    for rk in hc_result_keys:
                        result_json = await self.redis_client.get(rk)
                        if result_json:
                            try:
                                result_obj = json.loads(result_json)
                                hc_id = result_obj.get("healthCheckId", "")
                                results_map[hc_id] = result_obj
                            except Exception:
                                continue

                    # Merge definitions with results
                    health_checks = []
                    for hc_def in health_check_defs:
                        hc_id = hc_def.get("id", "")
                        result = results_map.get(hc_id)

                        # Extract sensor dependencies from rule conditions
                        sensor_deps = set()
                        rules = hc_def.get("rules", [])
                        for rule in rules:
                            for condition in rule.get("conditions", []):
                                sid = condition.get("sensorId", "")
                                fid = condition.get("fieldId", "")
                                if sid:
                                    sensor_deps.add(f"{sid}.{fid}" if fid else sid)

                        entry = {
                            "id": hc_id,
                            "prettyName": hc_def.get("prettyName", hc_id),
                            "prettyDesc": hc_def.get("prettyDesc", ""),
                            "defaultStatus": hc_def.get("defaultStatus", "UNKNOWN"),
                            "ruleEvaluation": hc_def.get("ruleEvaluation", "WORST"),
                            "ruleCount": len(rules),
                            "stalenessThresholdSeconds": hc_def.get("stalenessThresholdSeconds", 30),
                            "sensorDependencies": sorted(sensor_deps),
                            "scored": result is not None,
                        }

                        if result:
                            entry["status"] = result.get("status", "UNKNOWN")
                            entry["scoredAt"] = result.get("scoredAt")
                            entry["sensorDataTimestamp"] = result.get("sensorDataTimestamp")
                            entry["ruleResults"] = result.get("ruleResults", [])
                        else:
                            entry["status"] = "NOT_SCORED"
                            entry["scoredAt"] = None
                            entry["sensorDataTimestamp"] = None
                            entry["ruleResults"] = []

                        health_checks.append(entry)

                    scored_count = sum(1 for hc in health_checks if hc["scored"])

                    missions_data.append({
                        "manager_id": manager_id,
                        "user_id": user_id,
                        "mission_id": mission_id,
                        "mission_name": mission_obj.get("name", mission_id),
                        "activated_at": mission_data.get("activatedAt"),
                        "health_check_count": len(health_checks),
                        "scored_count": scored_count,
                        "alert_rule_count": len(alert_rule_defs),
                        "health_checks": health_checks,
                    })

                except Exception as e:
                    logger.error(f"Failed to process mission key {key}: {e}")
                    continue

        except Exception as e:
            logger.error(f"Failed to get health check inspection data: {e}")

        return {
            "missions": missions_data,
            "timestamp": utc_now().isoformat() + "Z",
        }
