#!/usr/bin/env python3
"""
Example usage of the Odyssey Health Publisher class.
This script demonstrates key generation, setup, and data publishing.
"""

import asyncio
import sys
import os
from pathlib import Path

# Add the project root to the Python path
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..'))

from shared.publishers import Publisher, generate_key_pair


async def example_basic_usage():
    """Basic example of using the Publisher class."""
    print("=== Basic Publisher Usage Example ===\n")
    
    publisher_id = "example_weather_station"
    server_url = "http://localhost:8000"
    
    # Check if private key exists, generate if not
    keys_dir = Path("./keys")
    private_key_path = keys_dir / f"{publisher_id}_private.pem"
    
    if not private_key_path.exists():
        print(f"Generating RSA key pair for publisher '{publisher_id}'...")
        generate_key_pair(publisher_id)
        print()
    
    try:
        # Initialize publisher
        publisher = Publisher(
            server_url=server_url,
            publisher_id=publisher_id
        )
        
        # Print setup information (copy public key to server config)
        print("Publisher setup information:")
        publisher.print_setup_info()
        
        # Publish some example sensor data
        print("Publishing sensor data...")
        
        # Temperature sensor
        result = await publisher.publish_data(
            sensor_id="temperature_sensor",
            fields=[("temperature", 23.5), ("unit", "celsius")],
            tags=[("location", "outdoor"), ("station_id", "ws001")]
        )
        
        if result.success:
            print(f"✅ Temperature data: {result.message}")
        else:
            print(f"❌ Temperature data failed: {result.message} (Code: {result.error_code})")
        
        # Clean up
        await publisher.close()
        
    except Exception as e:
        print(f"❌ Error: {e}")

async def example_error_handling():
    """Example demonstrating comprehensive error handling."""
    print("\n=== Error Handling Example ===\n")
    
    publisher_id = "example_weather_station"
    server_url = "http://localhost:8000"  # This might not be running
    
    try:
        publisher = Publisher(
            server_url=server_url,
            publisher_id=publisher_id,
            timeout_seconds=5  # Short timeout for demo
        )
        
        result = await publisher.publish_data(
            sensor_id="test_sensor",
            fields=[("value", 42)]
        )
        
        if not result.success:
            print(f"Publish failed: {result.message}")
            print(f"Error code: {result.error_code}")
            print(f"Status code: {result.status_code}")
            
            # Handle specific error types
            if result.error_code == "CONNECTION_ERROR":
                print("💡 Suggestion: Check if Odyssey Server is running")
            elif result.error_code == "AUTHENTICATION_FAILED":
                print("💡 Suggestion: Verify publisher configuration on server")
            elif result.error_code == "ACCESS_FORBIDDEN":
                print("💡 Suggestion: Add sensor ID to publisher's allowed sensors")
            elif result.error_code == "TIMEOUT":
                print("💡 Suggestion: Increase timeout or check server performance")
        else:
            print(f"✅ Success: {result.message}")
        
        await publisher.close()
        
    except Exception as e:
        print(f"❌ Unexpected error: {e}")
        print("💡 Check logs for more details")


def example_key_generation():
    """Example of generating RSA key pairs."""
    print("\n=== Key Generation Example ===\n")
    
    publisher_ids = ["station_001", "station_002", "mobile_sensor"]
    
    for publisher_id in publisher_ids:
        keys_dir = Path("./example_keys")
        private_key_path = keys_dir / f"{publisher_id}_private.pem"
        
        if not private_key_path.exists():
            print(f"Generating keys for {publisher_id}...")
            generate_key_pair(publisher_id, keys_dir="./example_keys")
        else:
            print(f"Keys already exist for {publisher_id}")
    
    print("\n✅ Key generation complete")


async def main():
    """Run all examples."""
    print("Odyssey Health Publisher Examples")
    print("=" * 50)
    
    # Key generation example (synchronous)
    example_key_generation()
    
    # Basic usage example
    await example_basic_usage()
    
    # Error handling example
    await example_error_handling()
    
    print("\n" + "=" * 50)
    print("Examples complete!")
    print("\nTo use with a real Odyssey Server:")
    print("1. Start your Odyssey Server (docker-compose up)")
    print("2. Copy the public key from the setup info to config/publishers.json")
    print("3. Add your sensor IDs to the publisher configuration")
    print("4. Run this script again")


if __name__ == "__main__":
    # Run the examples
    asyncio.run(main())
