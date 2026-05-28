"""
Influx Publisher - Subscribes to sensor data and publishes to InfluxDB.
Connects to Odyssey Server WebSocket stream and writes data to InfluxDB.
Also processes alert events from Redis queue and writes to InfluxDB.
"""

from shared.utils import setup_logging
from shared.core import ConfigManager
from shared.models import SensorData, SensorDataMessage, PingMessage, PongMessage, AlertEvent, AlertEventType
import asyncio
import json
import os
from datetime import datetime, timezone
from typing import List, Optional

import websockets
import redis.asyncio as redis
from influxdb_client import InfluxDBClient, Point
from influxdb_client.client.write_api import SYNCHRONOUS

# Import shared modules
import sys
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..'))


class InfluxPublisher:
    """
    Publisher that subscribes to Odyssey Server WebSocket stream
    and writes sensor data to InfluxDB.
    Also processes alert events from Redis queue.
    """

    # Constants for alert events
    ALERT_EVENTS_QUEUE = "alert_events_queue"
    ALERT_EVENTS_MEASUREMENT = "alert_events"

    def __init__(self):
        self.logger = setup_logging("influx-publisher")
        self.influxdb_client: Optional[InfluxDBClient] = None
        self.write_api = None
        self.websocket = None
        self.redis_client = None
        self.running = False

        # Configuration
        self.odyssey_server_url = os.getenv(
            "ODYSSEY_SERVER_URL", "ws://localhost:8000/stream")
        self.redis_url = os.getenv("REDIS_URL", "redis://localhost:6379")
        self.influxdb_config = ConfigManager.get_influxdb_config()

        # Batch configuration for performance
        self.batch_size = int(os.getenv("BATCH_SIZE", "100"))
        self.flush_interval = int(os.getenv("FLUSH_INTERVAL_SECONDS", "5"))
        self.pending_points: List[Point] = []

        # Alert event processing configuration
        self.alert_queue_poll_interval = int(
            os.getenv("ALERT_QUEUE_POLL_INTERVAL_SECONDS", "1"))
        self.pending_alert_points: List[Point] = []

    async def start(self):
        """Start the publisher"""
        self.logger.info("Starting Influx Publisher...")

        # Initialize InfluxDB client
        await self.init_influxdb()

        # Initialize Redis client for alert events
        await self.init_redis()

        # Start WebSocket connection and processing with alert queue processing
        self.running = True

        # Run both tasks concurrently
        await asyncio.gather(
            self.connect_and_process(),
            self.process_alert_events_loop(),
            return_exceptions=True
        )

    async def stop(self):
        """Stop the publisher"""
        self.logger.info("Stopping Influx Publisher...")
        self.running = False

        # Flush any pending points
        if self.pending_points:
            await self.flush_pending_points()

        # Flush any pending alert points
        if self.pending_alert_points:
            await self.flush_pending_alert_points()

        # Close connections
        if self.websocket:
            await self.websocket.close()

        if self.redis_client:
            await self.redis_client.close()
            self.logger.info("Disconnected from Redis")

        if self.influxdb_client:
            self.influxdb_client.close()

        self.logger.info("Influx Publisher stopped")

    async def init_redis(self):
        """Initialize Redis client for alert events queue"""
        try:
            self.redis_client = redis.from_url(
                self.redis_url,
                encoding="utf-8",
                decode_responses=True
            )

            # Test connection
            await self.redis_client.ping()
            self.logger.info("Connected to Redis successfully")

        except Exception as e:
            self.logger.error(f"Failed to initialize Redis: {e}")
            raise

    async def init_influxdb(self):
        """Initialize InfluxDB client and write API"""
        try:
            self.influxdb_client = InfluxDBClient(
                url=self.influxdb_config["url"],
                token=self.influxdb_config["token"],
                org=self.influxdb_config["org"]
            )

            # Test connection
            health = self.influxdb_client.health()
            if health.status == "pass":
                self.logger.info("Connected to InfluxDB successfully")
            else:
                raise Exception(
                    f"InfluxDB health check failed: {health.message}")

            # Initialize write API with batching
            self.write_api = self.influxdb_client.write_api(
                write_options=SYNCHRONOUS)

        except Exception as e:
            self.logger.error(f"Failed to initialize InfluxDB: {e}")
            raise

    async def connect_and_process(self):
        """Connect to WebSocket and process messages"""
        retry_count = 0
        max_retries = 10

        while self.running and retry_count < max_retries:
            try:
                self.logger.info(
                    f"Connecting to Odyssey Server at {self.odyssey_server_url}")

                async with websockets.connect(self.odyssey_server_url) as websocket:
                    self.websocket = websocket
                    retry_count = 0  # Reset retry count on successful connection

                    self.logger.info("Connected to Odyssey Server WebSocket")

                    # Start background flush task
                    flush_task = asyncio.create_task(self.periodic_flush())

                    try:
                        # Process incoming messages
                        async for message in websocket:
                            await self.process_message(message)

                    except websockets.exceptions.ConnectionClosed:
                        self.logger.warning("WebSocket connection closed")
                    finally:
                        flush_task.cancel()

            except Exception as e:
                retry_count += 1
                self.logger.error(
                    f"WebSocket connection error (attempt {retry_count}/{max_retries}): {e}")

                if retry_count < max_retries:
                    # Exponential backoff, max 60 seconds
                    wait_time = min(2 ** retry_count, 60)
                    self.logger.info(f"Retrying in {wait_time} seconds...")
                    await asyncio.sleep(wait_time)
                else:
                    self.logger.error(
                        "Max retries exceeded, stopping publisher")
                    break

    async def process_message(self, message: str):
        """Process incoming WebSocket message"""
        try:
            message_data = json.loads(message)
            message_type = message_data.get("type")

            if message_type == "SENSOR_DATA":
                # Process sensor data message
                sensor_data_msg = SensorDataMessage.model_validate(
                    message_data)
                await self.process_sensor_data(sensor_data_msg.data)

            elif message_type == "PING":
                # Respond to PING with PONG
                ping_msg = PingMessage.model_validate(message_data)
                pong_response = PongMessage(ping_timestamp=ping_msg.timestamp)
                await self.websocket.send(pong_response.model_dump_json())

            else:
                self.logger.debug(f"Ignoring message type: {message_type}")

        except json.JSONDecodeError as e:
            self.logger.warning(f"Invalid JSON message: {e}")
        except Exception as e:
            self.logger.error(f"Error processing message: {e}")

    async def process_sensor_data(self, sensor_data: SensorData):
        """Process sensor data and add to batch for InfluxDB"""
        try:
            # Convert sensor data to InfluxDB Point
            point = self.sensor_data_to_point(sensor_data)

            # Add to pending batch
            self.pending_points.append(point)

            self.logger.debug(
                f"Queued sensor data from {sensor_data.SensorId} for InfluxDB")

            # Flush if batch is full
            if len(self.pending_points) >= self.batch_size:
                await self.flush_pending_points()

        except Exception as e:
            self.logger.error(f"Error processing sensor data: {e}")

    def sensor_data_to_point(self, sensor_data: SensorData) -> Point:
        """
        Convert SensorData to InfluxDB Point.

        Args:
            sensor_data: Sensor data to convert

        Returns:
            InfluxDB Point object

        Note:
            Array fields are JSON-serialized and stored with "_json" suffix appended
            to the field name. This makes array data identifiable in InfluxDB queries.
            For example, a field "vibration_samples" containing [0.1, 0.2, 0.3] will be
            stored as "vibration_samples_json" with value "[0.1, 0.2, 0.3]".
        """
        # Create point with measurement name as sensor ID
        point = Point(sensor_data.SensorId)

        # Set timestamp
        point.time(sensor_data.Time)

        # Add tags
        for tag_key, tag_value in sensor_data.Tags.items():
            point.tag(tag_key, tag_value)

        # Add fields
        for field_key, field_value in sensor_data.Fields.items():
            # Handle array fields - serialize to JSON with "_json" suffix
            if isinstance(field_value, list):
                json_field_key = f"{field_key}_json"
                point.field(json_field_key, json.dumps(field_value))
                self.logger.debug(
                    f"Serialized array field '{field_key}' to '{json_field_key}'")
            # InfluxDB native types
            elif isinstance(field_value, bool):
                point.field(field_key, field_value)
            elif isinstance(field_value, int):
                point.field(field_key, field_value)
            elif isinstance(field_value, float):
                point.field(field_key, field_value)
            else:
                # Convert other types to string
                point.field(field_key, str(field_value))

        return point

    async def flush_pending_points(self):
        """Flush pending points to InfluxDB"""
        if not self.pending_points:
            return

        try:
            # Write points to InfluxDB
            self.write_api.write(
                bucket=self.influxdb_config["bucket"],
                org=self.influxdb_config["org"],
                record=self.pending_points
            )

            count = len(self.pending_points)
            self.logger.info(f"Wrote {count} points to InfluxDB")

            # Clear pending points
            self.pending_points.clear()

        except Exception as e:
            self.logger.error(f"Error writing to InfluxDB: {e}")
            # Keep points for retry on next flush

    async def periodic_flush(self):
        """Periodic flush task to ensure data is written regularly"""
        while self.running:
            try:
                await asyncio.sleep(self.flush_interval)
                if self.pending_points:
                    await self.flush_pending_points()

            except asyncio.CancelledError:
                break
            except Exception as e:
                self.logger.error(f"Error in periodic flush: {e}")

    # =========================================================================
    # Alert Event Processing
    # =========================================================================

    async def process_alert_events_loop(self):
        """
        Background task to process alert events from Redis queue.
        Runs continuously while the publisher is running.
        """
        self.logger.info("Starting alert events processing loop...")

        while self.running:
            try:
                # Try to get an event from the queue with blocking pop
                result = await self.redis_client.blpop(
                    self.ALERT_EVENTS_QUEUE,
                    timeout=self.alert_queue_poll_interval
                )

                if result:
                    queue_name, event_json = result
                    await self.process_alert_event(event_json)

            except asyncio.CancelledError:
                self.logger.info("Alert events processing loop cancelled")
                break
            except Exception as e:
                self.logger.error(
                    f"Error in alert events processing loop: {e}")
                await asyncio.sleep(1)  # Brief pause on error

        self.logger.info("Alert events processing loop stopped")

    async def process_alert_event(self, event_json: str):
        """
        Process a single alert event from the queue.

        Args:
            event_json: JSON string of the AlertEvent
        """
        try:
            # Parse the alert event
            event = AlertEvent.model_validate_json(event_json)

            # Convert to InfluxDB point
            point = self.alert_event_to_point(event)

            # Add to pending batch
            self.pending_alert_points.append(point)

            self.logger.info(
                f"Queued alert event: {event.event_type.value} "
                f"for alert '{event.alert.alert_id}'"
            )

            # Flush if batch is full (use smaller batch for alerts since they're less frequent)
            if len(self.pending_alert_points) >= 10:
                await self.flush_pending_alert_points()

        except Exception as e:
            self.logger.error(f"Error processing alert event: {e}")

    def alert_event_to_point(self, event: AlertEvent) -> Point:
        """
        Convert AlertEvent to InfluxDB Point.

        Args:
            event: AlertEvent to convert

        Returns:
            InfluxDB Point object
        """
        # Create point with measurement name
        point = Point(self.ALERT_EVENTS_MEASUREMENT)

        # Set timestamp from event
        point.time(event.timestamp)

        # Add tags for indexing and filtering
        point.tag("event_type", event.event_type.value)
        point.tag("alert_id", event.alert.alert_id)
        point.tag("severity", event.alert.severity.value)
        point.tag("system", event.alert.system)
        point.tag("manager_id", event.alert.manager_id)
        point.tag("user_id", event.alert.user_id)
        point.tag("mission_id", event.alert.mission_id)

        # Add fields
        point.field("alert_name", event.alert.name)
        point.field("message", event.alert.message)
        point.field("logical_operator", event.alert.logical_operator)

        # Add trigger time
        if event.alert.triggered_at:
            point.field(
                "triggered_at",
                event.alert.triggered_at.isoformat()
            )

        # Add contributor count
        point.field(
            "contributor_count",
            len(event.alert.trigger_contributors)
        )

        # Add first contributor details if available
        if event.alert.trigger_contributors:
            first_contributor = event.alert.trigger_contributors[0]
            point.field("first_sensor_id", first_contributor.sensor_id)
            point.field("first_field_id", first_contributor.field_id)
            point.field("first_value", str(first_contributor.value))
            point.field("first_threshold", first_contributor.threshold)

        # Add contributors as JSON for detailed analysis
        contributors_json = json.dumps([
            {
                "sensor_id": c.sensor_id,
                "field_id": c.field_id,
                "value": c.value,
                "threshold": c.threshold,
                "timestamp": c.timestamp.isoformat()
            }
            for c in event.alert.trigger_contributors
        ])
        point.field("contributors_json", contributors_json)

        # Add sensor data if present
        if event.sensor_data:
            point.field("trigger_sensor_id", event.sensor_data.SensorId)
            point.field(
                "trigger_sensor_time",
                event.sensor_data.Time.isoformat()
            )

        return point

    async def flush_pending_alert_points(self):
        """Flush pending alert event points to InfluxDB"""
        if not self.pending_alert_points:
            return

        try:
            # Write points to InfluxDB
            self.write_api.write(
                bucket=self.influxdb_config["bucket"],
                org=self.influxdb_config["org"],
                record=self.pending_alert_points
            )

            count = len(self.pending_alert_points)
            self.logger.info(f"Wrote {count} alert event points to InfluxDB")

            # Clear pending points
            self.pending_alert_points.clear()

        except Exception as e:
            self.logger.error(f"Error writing alert events to InfluxDB: {e}")
            # Keep points for retry on next flush


async def main():
    """Main entry point for the publisher"""
    publisher = InfluxPublisher()

    try:
        await publisher.start()
    except KeyboardInterrupt:
        print("\nShutdown requested...")
    except Exception as e:
        print(f"Publisher error: {e}")
    finally:
        await publisher.stop()


if __name__ == "__main__":
    asyncio.run(main())
