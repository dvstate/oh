#!/usr/bin/env python3
"""
WebSocket Sensor Stream Test Script for Odyssey Health System.

This script connects to the Odyssey Server's sensor stream WebSocket endpoint
and continuously listens for published sensor data. For each received sensor,
it prints a formatted line showing:
- Timestamp when received
- Milliseconds since sensor reported timestamp
- Sensor ID
- Tags
- Fields and their values
"""

from shared.models import SensorData
import asyncio
import json
import sys
import os
from datetime import datetime, timezone
from typing import Dict, Any

import websockets

# Import shared modules
sys.path.append(os.path.join(os.path.dirname(__file__), '..'))


class SensorStreamListener:
    """WebSocket client for listening to Odyssey Server sensor stream"""

    def __init__(self, odyssey_server_url: str = "ws://localhost:8000"):
        self.odyssey_server_url = odyssey_server_url
        self.stream_url = f"{odyssey_server_url}/stream"
        self.message_count = 0

    def calculate_latency_ms(self, sensor_timestamp: str) -> float:
        """Calculate milliseconds between sensor timestamp and now"""
        try:
            # Parse the sensor timestamp
            sensor_time = datetime.fromisoformat(
                sensor_timestamp.replace('Z', '+00:00'))

            # Get current time
            current_time = datetime.now(timezone.utc)

            # Calculate difference in milliseconds
            latency = (current_time - sensor_time).total_seconds() * 1000
            return latency

        except Exception as e:
            print(f"Error calculating latency: {e}")
            return 0.0

    def format_tags(self, tags: Dict[str, str]) -> str:
        """Format tags dictionary as a readable string"""
        if not tags:
            return "{}"

        tag_pairs = [f"{k}={v}" for k, v in tags.items()]
        return "{" + ", ".join(tag_pairs) + "}"

    def format_fields(self, fields: Dict[str, Any]) -> str:
        """Format fields dictionary as a readable string"""
        if not fields:
            return "{}"

        field_pairs = []
        for k, v in fields.items():
            if isinstance(v, float):
                field_pairs.append(f"{k}={v:.2f}")
            elif isinstance(v, list):
                # Format array fields - show length and preview
                if len(v) <= 3:
                    # Show full array for small arrays
                    arr_str = str(v)
                else:
                    # Show preview for larger arrays: [first, ..., last] (N items)
                    arr_str = f"[{v[0]}, ..., {v[-1]}] ({len(v)} items)"
                field_pairs.append(f"{k}={arr_str}")
            else:
                field_pairs.append(f"{k}={v}")

        return "{" + ", ".join(field_pairs) + "}"

    def print_sensor_data(self, sensor_data: Dict[str, Any]):
        """Print formatted sensor data line"""
        try:
            # Extract sensor data fields
            sensor_id = sensor_data.get("SensorId", "unknown")
            sensor_timestamp = sensor_data.get("Time", "")
            tags = sensor_data.get("Tags", {})
            fields = sensor_data.get("Fields", {})

            # Calculate timing information
            current_time = datetime.now(timezone.utc)
            latency_ms = self.calculate_latency_ms(sensor_timestamp)

            # Format components - ensure UTC timestamp with 'Z' suffix
            timestamp_str = current_time.isoformat().replace('+00:00', 'Z')
            tags_str = self.format_tags(tags)
            fields_str = self.format_fields(fields)

            # Print formatted line
            print(f"[{timestamp_str}] Latency: {latency_ms:7.2f}ms | "
                  f"Sensor: {sensor_id:15} | Tags: {tags_str:25} | Fields: {fields_str}")

        except Exception as e:
            print(f"Error formatting sensor data: {e}")

    async def handle_message(self, message: str):
        """Handle incoming WebSocket message"""
        try:
            message_data = json.loads(message)
            message_type = message_data.get("type", "unknown")

            if message_type == "SENSOR_DATA":
                # Extract sensor data from the message
                sensor_data = message_data.get("data", {})
                self.message_count += 1
                self.print_sensor_data(sensor_data)

            elif message_type == "PING":
                # Respond to PING messages for latency monitoring
                return {
                    "type": "PONG",
                    "ping_timestamp": message_data.get("timestamp"),
                    "timestamp": datetime.now(timezone.utc).isoformat().replace('+00:00', 'Z')
                }

        except json.JSONDecodeError as e:
            print(f"Error parsing message JSON: {e}")
        except Exception as e:
            print(f"Error handling message: {e}")

        return None

    async def listen_to_stream(self):
        """Connect to WebSocket stream and listen for sensor data"""
        print("=" * 80)
        print("ODYSSEY HEALTH SENSOR STREAM LISTENER")
        print("=" * 80)
        print(f"Connecting to: {self.stream_url}")
        print("Listening for sensor data... (Press Ctrl+C to stop)")
        print()
        print(
            f"{'Timestamp':<26} | {'Latency':<12} | {'Sensor':<15} | {'Tags':<25} | Fields")
        print("-" * 80)

        try:
            async with websockets.connect(self.stream_url) as websocket:
                print("✓ Connected to sensor stream")

                while True:
                    try:
                        # Wait for incoming message
                        message = await websocket.recv()

                        # Handle the message
                        response = await self.handle_message(message)

                        # Send response if needed (e.g., PONG)
                        if response:
                            await websocket.send(json.dumps(response))

                    except websockets.exceptions.ConnectionClosed:
                        print("\n✗ WebSocket connection closed")
                        break
                    except KeyboardInterrupt:
                        print("\n✓ Stopping sensor stream listener...")
                        break

        except websockets.exceptions.InvalidURI:
            print(f"✗ Invalid WebSocket URI: {self.stream_url}")
        except websockets.exceptions.ConnectionRefused:
            print(
                f"✗ Connection refused. Is the Odyssey Server running at {self.odyssey_server_url}?")
        except Exception as e:
            print(f"✗ WebSocket connection error: {e}")

        print(
            f"\nSession summary: Received {self.message_count} sensor data messages")


async def main():
    """Main function"""
    # Check for help argument
    if len(sys.argv) > 1 and sys.argv[1] in ["-h", "--help", "help"]:
        print("Usage: python3 tail_sensor_stream.py [ODYSSEY_SERVER_URL]")
        print()
        print("Arguments:")
        print("  ODYSSEY_SERVER_URL    WebSocket URL of the Odyssey Server (default: ws://localhost:8000)")
        print("                        Can be provided as ws://host:port or just host:port")
        print()
        print("Examples:")
        print("  python3 tail_sensor_stream.py")
        print("  python3 tail_sensor_stream.py ws://localhost:8000")
        print("  python3 tail_sensor_stream.py localhost:8000")
        print("  python3 tail_sensor_stream.py ws://192.168.1.100:8000")
        return

    # Allow custom server URL via command line argument
    server_url = "ws://localhost:8000"
    if len(sys.argv) > 1:
        server_url = sys.argv[1]
        # Auto-add ws:// prefix if not present
        if not server_url.startswith("ws://") and not server_url.startswith("wss://"):
            server_url = f"ws://{server_url}"

    # Create listener and start streaming
    listener = SensorStreamListener(server_url)

    try:
        await listener.listen_to_stream()
    except KeyboardInterrupt:
        print("\n✓ Sensor stream listener stopped by user")
    except Exception as e:
        print(f"\n✗ Unexpected error: {e}")


if __name__ == "__main__":
    # Handle Ctrl+C gracefully
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\n✓ Exiting...")
        sys.exit(0)
