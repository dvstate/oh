"""
Health Check Worker - Processes sensor data and computes health scores.
Multiple instances can run concurrently to handle high throughput.
Integrated with Active Mission system for dynamic health check loading.
"""

from shared.utils import setup_logging
from shared.services import (
    SensorQueueService, HealthCheckCacheService,
    MissionDiscoveryService, MissionHealthChecks,
    AlertCacheService, AlertEngine, AlertStateService, MissionContext,
    HealthCheckEngine, SensorDataStore
)
from shared.core import RedisManager, ConfigManager
from shared.models import (
    SensorData, HealthCheck, HealthCheckResult, AlertRule
)
import asyncio
import json
import os
from datetime import datetime
from typing import List, Dict, Any, Optional, Union, Tuple

# Import shared modules
import sys
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..'))


class HealthCheckWorker:
    """
    Health Check Worker that processes sensor data from Redis queue.
    Integrated with Active Mission system for dynamic health check management
    and alert processing.
    """

    def __init__(self, worker_id: str = None):
        self.worker_id = worker_id or os.getenv("WORKER_ID", "worker-unknown")
        self.logger = setup_logging(f"health-check-worker-{self.worker_id}")
        self.redis_manager = RedisManager(ConfigManager.get_redis_url())

        # Services - will be initialized after Redis connection
        self.sensor_queue_service = None
        self.health_check_cache_service = None
        self.mission_discovery_service = None

        # Alert services - will be initialized after Redis connection
        self.alert_cache_service = None
        self.alert_engine = None
        self.alert_state_service = None

        # Health check engine
        self.health_check_engine = HealthCheckEngine()

        # Sensor data stores for health checks (one per mission for isolation)
        self.sensor_data_stores: Dict[str, SensorDataStore] = {}

        # Active missions and health checks
        self.active_missions: Dict[str, MissionHealthChecks] = {}
        self.total_health_check_count = 0
        self.total_alert_rule_count = 0

        # Worker control
        self.running = False
        self.mission_discovery_interval = float(
            os.getenv("MISSION_DISCOVERY_INTERVAL", "30.0"))  # seconds

    async def start(self):
        """Start the worker"""
        self.logger.info(f"Starting Health Check Worker {self.worker_id}")

        try:
            # Connect to Redis
            await self.redis_manager.connect()

            # Initialize services after Redis connection
            self.sensor_queue_service = SensorQueueService(self.redis_manager)
            self.health_check_cache_service = HealthCheckCacheService(
                self.redis_manager)
            self.mission_discovery_service = MissionDiscoveryService(
                self.redis_manager)

            # Initialize alert services
            self.alert_cache_service = AlertCacheService(self.redis_manager)
            self.alert_engine = AlertEngine()
            self.alert_state_service = AlertStateService(
                self.alert_cache_service)

            # Initial mission discovery
            await self.discover_missions()

            self.running = True

            # Start concurrent tasks with individual error handling
            await asyncio.gather(
                self._run_processing_loop_with_error_handling(),
                self._run_mission_discovery_loop_with_error_handling(),
                return_exceptions=True
            )
        except Exception as e:
            self.logger.error(f"Failed to start health check worker: {e}")
            raise

    async def stop(self):
        """Stop the worker"""
        self.logger.info(f"Stopping Health Check Worker {self.worker_id}")
        self.running = False
        await self.redis_manager.disconnect()

    async def _run_processing_loop_with_error_handling(self):
        """Wrapper for processing loop with comprehensive error handling and logging"""
        try:
            self.logger.info(
                f"Starting processing loop for worker {self.worker_id}")
            await self.processing_loop()
        except Exception as e:
            self.logger.error(
                f"Processing loop failed with error: {e}", exc_info=True)
            # Don't re-raise to prevent killing the entire worker

    async def _run_mission_discovery_loop_with_error_handling(self):
        """Wrapper for mission discovery loop with comprehensive error handling and logging"""
        try:
            self.logger.info(
                f"Starting mission discovery loop for worker {self.worker_id}")
            await self.mission_discovery_loop()
        except Exception as e:
            self.logger.error(
                f"Mission discovery loop failed with error: {e}", exc_info=True)
            # Don't re-raise to prevent killing the entire worker

    async def discover_missions(self):
        """Discover active missions and update health check rules."""
        try:
            added_keys, removed_keys = await self.mission_discovery_service.update_active_missions()

            # Update local cache
            self.active_missions = self.mission_discovery_service.active_missions.copy()
            self.total_health_check_count = self.mission_discovery_service.get_health_check_count()
            self.total_alert_rule_count = self.mission_discovery_service.get_alert_rule_count()

            # Manage sensor data stores for health checks
            # Create stores for new missions, remove stores for removed missions
            for key in added_keys:
                if key not in self.sensor_data_stores:
                    self.sensor_data_stores[key] = SensorDataStore()
                    self.logger.debug(
                        f"Created sensor data store for mission: {key}")

            for key in removed_keys:
                if key in self.sensor_data_stores:
                    del self.sensor_data_stores[key]
                    self.logger.debug(
                        f"Removed sensor data store for mission: {key}")

            # Keep history retention aligned with current mission definitions.
            # Existing mission keys may change measurement windows without being
            # added or removed, so refresh retention on every discovery pass.
            for key, mission in self.active_missions.items():
                if key not in self.sensor_data_stores:
                    self.sensor_data_stores[key] = SensorDataStore()
                retention_seconds = self._history_retention_seconds(mission)
                self.sensor_data_stores[key].set_retention_seconds(
                    retention_seconds)
                self.logger.debug(
                    f"Configured sensor data retention for mission {key}: "
                    f"{retention_seconds}s")

            # Log mission changes
            if added_keys:
                self.logger.info(f"Added missions: {list(added_keys)}")
                for key in added_keys:
                    mission = self.active_missions.get(key)
                    if mission:
                        self.logger.info(
                            f"  Mission {key}: {len(mission.health_checks)} health checks, "
                            f"{len(mission.alert_rules)} alerts"
                        )

            if removed_keys:
                self.logger.info(f"Removed missions: {list(removed_keys)}")

            self.logger.info(
                f"Active missions: {len(self.active_missions)}, "
                f"Total health checks: {self.total_health_check_count}, "
                f"Total alerts: {self.total_alert_rule_count}"
            )

        except Exception as e:
            self.logger.error(f"Failed to discover missions: {e}")

    def _history_retention_seconds(self, mission_health_checks: MissionHealthChecks) -> int:
        """Return bounded sample retention needed by a mission's health checks."""
        max_seconds = self.health_check_engine.default_staleness_threshold

        for health_check in mission_health_checks.health_checks:
            max_seconds = max(
                max_seconds,
                getattr(health_check, "stalenessThresholdSeconds", 0)
            )
            for rule in health_check.rules:
                for condition in rule.conditions:
                    if condition.measurement:
                        max_seconds = max(
                            max_seconds,
                            condition.measurement.windowSeconds
                        )

        return int(max_seconds) + 60

    async def mission_discovery_loop(self):
        """Background loop for discovering mission changes."""
        self.logger.info(
            f"Starting mission discovery loop (interval: {self.mission_discovery_interval}s)")

        while self.running:
            try:
                await asyncio.sleep(self.mission_discovery_interval)
                if self.running:  # Check again after sleep
                    await self.discover_missions()

            except Exception as e:
                self.logger.error(f"Error in mission discovery loop: {e}")
                await asyncio.sleep(5.0)  # Wait before retrying

    async def processing_loop(self):
        """Main sensor data processing loop"""
        self.logger.info(f"Worker {self.worker_id} started processing")

        loop_count = 0
        while self.running:
            try:
                loop_count += 1
                self.logger.debug(f"Processing loop iteration {loop_count}")

                # Always pull data from the queue to prevent unbounded growth.
                # Even when there are no active missions, we must drain the
                # queue so it doesn't grow indefinitely.
                self.logger.debug("Attempting to get sensor data batch...")
                sensor_data_batch = await self.sensor_queue_service.get_sensor_data_batch(batch_size=10)

                if not sensor_data_batch:
                    # No data available, wait a bit before checking again
                    self.logger.debug("No data available in sensor queue")
                    await asyncio.sleep(1.0)
                    continue

                # If no active missions, data is consumed but not processed
                if not self.active_missions:
                    self.logger.debug(
                        f"No active missions — discarded {len(sensor_data_batch)} queued items")
                    continue

                self.logger.info(
                    f"Processing batch of {len(sensor_data_batch)} sensor data items")

                # Process each sensor data item
                for i, sensor_data in enumerate(sensor_data_batch):
                    self.logger.debug(
                        f"Processing sensor data item {i+1}/{len(sensor_data_batch)}: {sensor_data.SensorId}")
                    await self.process_sensor_data(sensor_data)

                self.logger.debug(
                    f"Completed processing batch of {len(sensor_data_batch)} items")

            except Exception as e:
                self.logger.error(
                    f"Error in processing loop iteration {loop_count}: {e}", exc_info=True)
                await asyncio.sleep(5.0)  # Wait before retrying

    async def process_sensor_data(self, sensor_data: SensorData):
        """
        Process a single sensor data item against all active mission health checks.
        """
        try:
            self.logger.debug(
                f"Processing sensor data: SensorId={sensor_data.SensorId}, Fields={sensor_data.Fields}, Tags={sensor_data.Tags}")
            processed_count = 0

            # Process against all health checks from all active missions
            for mission_key, mission_health_checks in self.active_missions.items():
                # Skip if no health checks
                if not mission_health_checks.has_health_checks():
                    continue

                self.logger.debug(
                    f"Checking mission {mission_key} with {len(mission_health_checks.health_checks)} health checks")

                # Get or create sensor data store for this mission
                if mission_key not in self.sensor_data_stores:
                    self.sensor_data_stores[mission_key] = SensorDataStore()

                store = self.sensor_data_stores[mission_key]
                # Update store with latest sensor data
                store.update(sensor_data)

                # Evaluate each health check
                for hc_idx, health_check in enumerate(mission_health_checks.health_checks):
                    self.logger.debug(
                        f"Evaluating health check {hc_idx + 1}/{len(mission_health_checks.health_checks)}: "
                        f"id={health_check.id}, ruleEvaluation={health_check.ruleEvaluation}, "
                        f"rules_count={len(health_check.rules)}"
                    )

                    # Evaluate using health check engine
                    result = self.health_check_engine.evaluate_health_check(
                        health_check,
                        store,
                        mission_health_checks.get_mission_context()
                    )

                    # Cache the result
                    await self.health_check_cache_service.cache_health_check_result(result)
                    processed_count += 1

                    self.logger.info(
                        f"✓ Health check {health_check.id} status: {result.status.value} "
                        f"for sensor {sensor_data.SensorId} "
                        f"in mission {mission_key}"
                    )

            if processed_count > 0:
                self.logger.info(
                    f"✓ Processed sensor {sensor_data.SensorId} against "
                    f"{processed_count} health checks"
                )
            else:
                self.logger.debug(
                    f"✗ No health checks matched for sensor {sensor_data.SensorId}"
                )

            # Process alerts for this sensor data
            await self._process_alerts(sensor_data)

        except Exception as e:
            self.logger.error(
                f"Error processing sensor data: {e}", exc_info=True)

    async def _process_alerts(self, sensor_data: SensorData):
        """
        Process sensor data against alert rules for all active missions.
        Evaluates alert trigger criteria and manages alert state transitions.

        Args:
            sensor_data: The sensor data to evaluate
        """
        if not self.alert_engine or not self.alert_state_service:
            return

        try:
            alert_processed_count = 0

            for mission_key, mission_health_checks in self.active_missions.items():
                # Skip if no alert rules
                if not mission_health_checks.alert_rules:
                    continue

                # Create mission context for alert state service
                mission_context = MissionContext(
                    manager_id=mission_health_checks.manager_id,
                    user_id=mission_health_checks.user_id,
                    mission_id=mission_health_checks.mission_id
                )

                # Evaluate each alert rule against this sensor data
                for alert_rule in mission_health_checks.alert_rules:
                    # Evaluate the alert rule
                    trigger_result = self.alert_engine.evaluate_alert(
                        alert_rule, sensor_data
                    )

                    # Skip if this sensor data doesn't apply to this alert
                    if trigger_result is None:
                        continue

                    alert_processed_count += 1

                    # Process through state machine
                    state_change = await self.alert_state_service.process_alert_trigger(
                        trigger_result,
                        mission_context,
                        sensor_data
                    )

                    if state_change and state_change.event:
                        self.logger.info(
                            f"🔔 Alert state change: {alert_rule.id} "
                            f"{state_change.previous_state} → {state_change.new_state} "
                            f"(mission: {mission_key})"
                        )

            if alert_processed_count > 0:
                self.logger.debug(
                    f"Processed sensor {sensor_data.SensorId} against "
                    f"{alert_processed_count} applicable alert rules"
                )

        except Exception as e:
            self.logger.error(f"Error processing alerts: {e}", exc_info=True)


async def main():
    """Main entry point for the worker"""
    worker_id = os.getenv("WORKER_ID", "worker-1")
    worker = HealthCheckWorker(worker_id)

    try:
        await worker.start()
    except KeyboardInterrupt:
        print("\nShutdown requested...")
    except Exception as e:
        print(f"Worker error: {e}")
    finally:
        await worker.stop()


if __name__ == "__main__":
    asyncio.run(main())
