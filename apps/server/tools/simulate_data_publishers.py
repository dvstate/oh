#!/usr/bin/env python3
"""
Configurable Sensor Data Publisher for Odyssey Health System.

This script continuously publishes sensor data to the Odyssey Health Server
with JWT authentication using the Publisher class:
- Number of unique sensors
- Publishing rate (requests per second)
- Random value variations between updates
- JWT-based authentication with RSA keys

The sensor values change randomly in small increments to simulate realistic
sensor behavior over time.
"""

from shared.publishers import Publisher, generate_key_pair
from shared.models import SensorData
import asyncio
import json
import random
import sys
import os
import time
import argparse
from datetime import datetime, timezone
from typing import Dict, List, Any, Optional
from dataclasses import dataclass, field
from pathlib import Path

# Import shared modules
sys.path.append(os.path.join(os.path.dirname(__file__), '..'))


@dataclass
class SensorConfig:
    """Configuration for a simulated sensor"""
    sensor_id: str
    tags: Dict[str, str]
    # field_name -> {type, min, max, current_value, increment_range}
    fields: Dict[str, Dict[str, Any]]

    def __post_init__(self):
        """Initialize current values for all fields"""
        for field_name, field_config in self.fields.items():
            if 'current_value' not in field_config:
                # Initialize with random value within range
                min_val = field_config['min']
                max_val = field_config['max']
                field_config['current_value'] = random.uniform(
                    min_val, max_val)


class SensorDataPublisher:
    """Configurable sensor data publisher for load testing and simulation"""

    def __init__(self,
                 odyssey_server_url: str = "http://localhost:8000",
                 publisher_id: str = "data_simulator",
                 private_key_path: Optional[str] = None,
                 num_sensors: int = 10,
                 publish_rate: float = 1.0,
                 increment_percentage: float = 5.0):
        """
        Initialize the sensor data publisher.

        Args:
            odyssey_server_url: URL of the Odyssey Server
            publisher_id: Publisher identifier for JWT authentication
            private_key_path: Path to RSA private key (auto-generated if None)
            num_sensors: Number of unique sensors to simulate
            publish_rate: Publishing rate in requests per second
            increment_percentage: Maximum percentage change per update (e.g., 5.0 = ±5%)
        """
        self.odyssey_server_url = odyssey_server_url
        self.publisher_id = publisher_id
        self.num_sensors = num_sensors
        self.publish_rate = publish_rate
        self.increment_percentage = increment_percentage / 100.0  # Convert to decimal

        # Initialize Publisher class
        self.publisher = None
        self.private_key_path = private_key_path

        # Statistics tracking
        self.total_published = 0
        self.successful_publishes = 0
        self.failed_publishes = 0
        self.start_time = None

        # Generate sensor configurations
        self.sensors = self._generate_sensor_configs()

    def _generate_sensor_configs(self) -> List[SensorConfig]:
        """Generate configurations for all simulated sensors"""
        sensors = []

        # Define sensor types with realistic ranges
        sensor_types = [
            {
                "type": "engine",
                "tags_template": {"engine_id": "main"},
                "fields": {
                    "rpm": {"type": "float", "min": 800, "max": 4000, "increment_range": 0.1},
                    "temperature": {"type": "float", "min": 60.0, "max": 120.0, "increment_range": 0.05},
                    "oil_pressure": {"type": "float", "min": 20.0, "max": 80.0, "increment_range": 0.08}
                }
            },
            {
                "type": "system",
                "tags_template": {},
                "fields": {
                    "cpu_percent": {"type": "float", "min": 10.0, "max": 95.0, "increment_range": 0.15},
                    "memory_percent": {"type": "float", "min": 30.0, "max": 90.0, "increment_range": 0.12},
                    "disk_usage": {"type": "float", "min": 40.0, "max": 85.0, "increment_range": 0.05}
                }
            },
            {
                "type": "navigation",
                "tags_template": {"gps_unit": "primary"},
                "fields": {
                    "latitude": {"type": "float", "min": 32.0, "max": 33.0, "increment_range": 0.001},
                    "longitude": {"type": "float", "min": -118.0, "max": -117.0, "increment_range": 0.001},
                    "altitude": {"type": "float", "min": 0.0, "max": 1000.0, "increment_range": 0.02},
                    "speed": {"type": "float", "min": 0.0, "max": 50.0, "increment_range": 0.1}
                }
            },
            {
                "type": "battery",
                "tags_template": {"battery_bank": "primary"},
                "fields": {
                    "voltage": {"type": "float", "min": 11.5, "max": 14.8, "increment_range": 0.02},
                    "current": {"type": "float", "min": -50.0, "max": 100.0, "increment_range": 0.1},
                    "charge_percent": {"type": "float", "min": 10.0, "max": 100.0, "increment_range": 0.05}
                }
            },
            {
                "type": "environmental",
                "tags_template": {"location": "deck"},
                "fields": {
                    "air_temperature": {"type": "float", "min": -10.0, "max": 45.0, "increment_range": 0.05},
                    "humidity": {"type": "float", "min": 30.0, "max": 95.0, "increment_range": 0.08},
                    "pressure": {"type": "float", "min": 980.0, "max": 1030.0, "increment_range": 0.02}
                }
            }
        ]

        # Generate sensors by cycling through types
        for i in range(self.num_sensors):
            sensor_type = sensor_types[i % len(sensor_types)]

            # Create unique sensor ID
            type_count = (i // len(sensor_types)) + 1
            sensor_id = f"{sensor_type['type']}_{type_count:03d}"

            # Create unique tags
            tags = sensor_type['tags_template'].copy()
            # Distribute across 5 vehicles
            tags['uxv_id'] = f"vehicle_{(i % 5) + 1:02d}"
            tags['sensor_instance'] = str(type_count)

            # Create sensor config
            sensor_config = SensorConfig(
                sensor_id=sensor_id,
                tags=tags,
                fields=sensor_type['fields'].copy()
            )

            sensors.append(sensor_config)

        return sensors

    def _update_sensor_values(self, sensor: SensorConfig):
        """Update sensor field values with small random increments"""
        for field_name, field_config in sensor.fields.items():
            current_value = field_config['current_value']
            min_val = field_config['min']
            max_val = field_config['max']
            increment_range = field_config['increment_range']

            # Calculate maximum change based on increment percentage
            max_change = current_value * self.increment_percentage

            # Apply increment range scaling
            max_change *= increment_range

            # Generate random change within bounds
            change = random.uniform(-max_change, max_change)
            new_value = current_value + change

            # Ensure value stays within bounds
            new_value = max(min_val, min(max_val, new_value))

            # Update current value
            field_config['current_value'] = new_value

    def _create_sensor_data(self, sensor: SensorConfig) -> tuple:
        """Create sensor data for publishing with the Publisher class"""
        # Update sensor values
        self._update_sensor_values(sensor)

        # Build fields list with current values
        fields = []
        for field_name, field_config in sensor.fields.items():
            value = field_config['current_value']

            # Round float values to reasonable precision
            if field_config['type'] == 'float':
                fields.append((field_name, round(value, 2)))
            else:
                fields.append((field_name, value))

        # Build tags list
        tags = list(sensor.tags.items())

        return sensor.sensor_id, fields, tags

    async def _publish_sensor_data(self, sensor: SensorConfig) -> bool:
        """Publish a single sensor data point using the Publisher class"""
        try:
            sensor_id, fields, tags = self._create_sensor_data(sensor)

            result = await self.publisher.publish_data(
                sensor_id=sensor_id,
                fields=fields,
                tags=tags
            )

            if result.success:
                self.successful_publishes += 1
                return True
            else:
                self.failed_publishes += 1

                # Provide helpful error messages
                if result.error_code == "AUTHENTICATION_FAILED":
                    print(
                        f"✗ Authentication failed for {sensor_id}: Check publisher configuration on server")
                elif result.error_code == "ACCESS_FORBIDDEN":
                    print(
                        f"✗ Access forbidden for {sensor_id}: Add sensor ID to publisher's allowed sensors")
                elif result.error_code == "CONNECTION_ERROR":
                    print(
                        f"✗ Connection error for {sensor_id}: Server may be down")
                else:
                    print(f"✗ Failed to publish {sensor_id}: {result.message}")

                return False

        except Exception as e:
            self.failed_publishes += 1
            print(f"✗ Unexpected error publishing {sensor.sensor_id}: {e}")
            return False

    def _print_statistics(self):
        """Print current publishing statistics"""
        if self.start_time is None:
            return

        elapsed_time = time.time() - self.start_time
        rate = self.total_published / elapsed_time if elapsed_time > 0 else 0
        success_rate = (self.successful_publishes /
                        self.total_published * 100) if self.total_published > 0 else 0

        print(f"\r📊 Published: {self.total_published} | "
              f"Success: {self.successful_publishes} ({success_rate:.1f}%) | "
              f"Failed: {self.failed_publishes} | "
              f"Rate: {rate:.1f} req/s | "
              f"Elapsed: {elapsed_time:.1f}s", end="", flush=True)

    def _setup_publisher(self):
        """Setup the Publisher class with key generation if needed"""
        # Check if private key exists, generate if not
        if self.private_key_path is None:
            # Use keys directory relative to this script (tools/keys/)
            keys_dir = Path(__file__).parent / "keys"
            keys_dir.mkdir(exist_ok=True)
            self.private_key_path = keys_dir / \
                f"{self.publisher_id}_private.pem"

        private_key_path = Path(self.private_key_path)

        if not private_key_path.exists():
            print(
                f"🔑 Generating RSA key pair for publisher '{self.publisher_id}'...")
            generate_key_pair(self.publisher_id,
                              keys_dir=private_key_path.parent)
            print("✓ RSA key pair generated successfully")
            print()

        # Initialize Publisher
        self.publisher = Publisher(
            server_url=self.odyssey_server_url,
            publisher_id=self.publisher_id,
            private_key_path=str(private_key_path)
        )

    def _display_setup_info(self):
        """Display publisher setup information and wait for user confirmation"""
        print("=" * 80)
        print("🔐 PUBLISHER AUTHENTICATION SETUP REQUIRED")
        print("=" * 80)
        print()

        # Display publisher information
        self.publisher.print_setup_info()

        # Get all unique sensor IDs that will be published
        sensor_ids = [sensor.sensor_id for sensor in self.sensors]

        print("📋 SENSOR IDs THAT WILL BE PUBLISHED:")
        for i, sensor_id in enumerate(sorted(set(sensor_ids)), 1):
            print(f"  {i:2d}. {sensor_id}")
        print()

        print("⚠️  BEFORE CONTINUING:")
        print("1. Edit your Odyssey Server's config/publishers.json file")
        print("2. Add a publisher entry with:")
        print(f"   - id: \"{self.publisher_id}\"")
        print("   - publicKey: (copy the public key shown above)")
        print("   - sensorIds: (include all sensor IDs listed above)")
        print("3. Restart your Odyssey Server to load the new configuration")
        print()

        print("📝 EXAMPLE PUBLISHER CONFIGURATION:")
        print("{")
        print(f'  "id": "{self.publisher_id}",')
        print(f'  "name": "Data Simulator",')
        print(f'  "description": "Automated sensor data simulation for testing",')
        print('  "sensorIds": [')
        for i, sensor_id in enumerate(sorted(set(sensor_ids))):
            comma = "," if i < len(set(sensor_ids)) - 1 else ""
            print(f'    "{sensor_id}"{comma}')
        print('  ],')
        print('  "publicKey": "(paste the public key from above)"')
        print("}")
        print()

        # Wait for user confirmation
        try:
            input("🚀 Press Enter once you have configured the publisher on the server...")
        except KeyboardInterrupt:
            print("\n❌ Setup cancelled by user")
            sys.exit(0)
        print()

    async def start_publishing(self, duration: Optional[float] = None):
        """
        Start continuous sensor data publishing.

        Args:
            duration: Duration in seconds to run (None for infinite)
        """
        # Setup publisher and display configuration info
        self._setup_publisher()
        self._display_setup_info()

        print("=" * 80)
        print("🚀 ODYSSEY HEALTH SENSOR DATA PUBLISHER")
        print("=" * 80)
        print(f"Server URL: {self.odyssey_server_url}")
        print(f"Publisher ID: {self.publisher_id}")
        print(f"Number of sensors: {self.num_sensors}")
        print(f"Publishing rate: {self.publish_rate} req/s")
        print(f"Value increment: ±{self.increment_percentage * 100:.1f}%")
        if duration:
            print(f"Duration: {duration} seconds")
        else:
            print("Duration: Infinite (Press Ctrl+C to stop)")
        print()

        # Display sensor summary
        print("📊 Configured sensors:")
        sensor_types = {}
        for sensor in self.sensors:
            sensor_type = sensor.sensor_id.split('_')[0]
            if sensor_type not in sensor_types:
                sensor_types[sensor_type] = 0
            sensor_types[sensor_type] += 1

        for sensor_type, count in sensor_types.items():
            print(f"  - {sensor_type}: {count} sensors")
        print()

        # Test server connectivity
        print("🔍 Testing server connectivity...")
        try:
            # Try to publish a test sensor to verify authentication
            test_sensor = self.sensors[0]
            sensor_id, fields, tags = self._create_sensor_data(test_sensor)

            result = await self.publisher.publish_data(
                sensor_id=sensor_id,
                fields=fields,
                tags=tags
            )

            if result.success:
                print("✓ Server is reachable and authentication is working")
                # Don't count this test publish in statistics
            else:
                print(f"⚠️  Server test failed: {result.message}")
                if result.error_code == "AUTHENTICATION_FAILED":
                    print(
                        "   → Check that the publisher is configured correctly on the server")
                elif result.error_code == "ACCESS_FORBIDDEN":
                    print(
                        "   → Check that all sensor IDs are included in the publisher configuration")
                print("   Continuing anyway...")

        except Exception as e:
            print(f"⚠️  Server connectivity test failed: {e}")
            print("   Continuing anyway...")
        print()

        # Start publishing
        print("🎯 Starting sensor data publishing... (Press Ctrl+C to stop)")
        print()

        self.start_time = time.time()
        end_time = self.start_time + duration if duration else None

        # Calculate delay between publishes
        delay_between_publishes = 1.0 / self.publish_rate if self.publish_rate > 0 else 1.0

        try:
            while True:
                # Check duration limit
                if end_time and time.time() >= end_time:
                    break

                # Select random sensor for this publish
                sensor = random.choice(self.sensors)

                # Publish sensor data
                await self._publish_sensor_data(sensor)

                self.total_published += 1

                # Print statistics every 10 publishes
                if self.total_published % 10 == 0:
                    self._print_statistics()

                # Wait before next publish
                await asyncio.sleep(delay_between_publishes)

        except KeyboardInterrupt:
            print("\n\n✓ Publishing stopped by user")

        finally:
            # Clean up publisher
            if self.publisher:
                await self.publisher.close()

        # Final statistics
        print("\n")
        print("=" * 80)
        print("📈 PUBLISHING SUMMARY")
        print("=" * 80)

        elapsed_time = time.time() - self.start_time
        avg_rate = self.total_published / elapsed_time if elapsed_time > 0 else 0
        success_rate = (self.successful_publishes /
                        self.total_published * 100) if self.total_published > 0 else 0

        print(f"Total published: {self.total_published}")
        print(f"Successful: {self.successful_publishes} ({success_rate:.1f}%)")
        print(f"Failed: {self.failed_publishes}")
        print(f"Average rate: {avg_rate:.2f} req/s")
        print(f"Total time: {elapsed_time:.1f} seconds")

        if self.failed_publishes > 0:
            print(
                f"\n⚠️  {self.failed_publishes} publishes failed. Check server status and logs.")
        else:
            print(f"\n🎉 All sensor data published successfully!")


def main():
    """Main function with command line argument parsing"""
    parser = argparse.ArgumentParser(
        description="Configurable sensor data publisher for Odyssey Health System with JWT authentication",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Default: 10 sensors at 1 req/s with ±5% value changes
  python3 simulate_data_publishers.py
  
  # High-throughput test: 50 sensors at 10 req/s
  python3 simulate_data_publishers.py --sensors 50 --rate 10
  
  # Stress test: 100 sensors at 100 req/s for 60 seconds
  python3 simulate_data_publishers.py --sensors 100 --rate 100 --duration 60
  
  # Custom publisher ID and key location
  python3 simulate_data_publishers.py --publisher-id "test_station" --key-path ./custom_key.pem
  
  # Custom server URL
  python3 simulate_data_publishers.py --server http://192.168.1.100:8000
        """
    )

    parser.add_argument(
        "--server", "-s",
        default="http://localhost:8000",
        help="Odyssey Server URL (default: http://localhost:8000)"
    )

    parser.add_argument(
        "--publisher-id", "-p",
        default="data_simulator",
        help="Publisher ID for JWT authentication (default: data_simulator)"
    )

    parser.add_argument(
        "--key-path", "-k",
        help="Path to RSA private key file (auto-generated if not specified)"
    )

    parser.add_argument(
        "--sensors", "-n",
        type=int,
        default=10,
        help="Number of unique sensors to simulate (default: 10)"
    )

    parser.add_argument(
        "--rate", "-r",
        type=float,
        default=1.0,
        help="Publishing rate in requests per second (default: 1.0)"
    )

    parser.add_argument(
        "--increment", "-i",
        type=float,
        default=5.0,
        help="Maximum percentage change per update (default: 5.0)"
    )

    parser.add_argument(
        "--duration", "-d",
        type=float,
        help="Duration in seconds to run (default: infinite)"
    )

    args = parser.parse_args()

    # Validate arguments
    if args.sensors <= 0:
        print("Error: Number of sensors must be positive")
        sys.exit(1)

    if args.rate <= 0:
        print("Error: Publishing rate must be positive")
        sys.exit(1)

    if args.increment < 0:
        print("Error: Increment percentage cannot be negative")
        sys.exit(1)

    if args.duration is not None and args.duration <= 0:
        print("Error: Duration must be positive")
        sys.exit(1)

    # Create and start publisher
    publisher = SensorDataPublisher(
        odyssey_server_url=args.server,
        publisher_id=args.publisher_id,
        private_key_path=args.key_path,
        num_sensors=args.sensors,
        publish_rate=args.rate,
        increment_percentage=args.increment
    )

    try:
        asyncio.run(publisher.start_publishing(args.duration))
    except KeyboardInterrupt:
        print("\n✓ Exiting...")
        sys.exit(0)
    except Exception as e:
        print(f"\n✗ Unexpected error: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()
