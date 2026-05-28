#!/usr/bin/env python3
"""
Test script for the Odyssey Health system.
Sends sample sensor data and verifies the system is working correctly.
"""

import asyncio
import json
import time
from datetime import datetime, timezone
from typing import List

import requests
import websockets

# Import shared modules
import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..'))

from shared.models import SensorData


class OdysseyHealthTester:
    """Test client for the Odyssey Health system"""
    
    def __init__(self, odyssey_server_url: str = "http://localhost:8000", 
                 health_check_server_url: str = "http://localhost:8001"):
        self.odyssey_server_url = odyssey_server_url
        self.health_check_server_url = health_check_server_url
        
    def test_system_info(self):
        """Test the system info endpoint"""
        print("Testing system info endpoint...")
        
        try:
            response = requests.get(f"{self.odyssey_server_url}/system")
            response.raise_for_status()
            
            info = response.json()
            print(f"System info: {info}")
            return True
            
        except Exception as e:
            print(f"System info test failed: {e}")
            return False
            
    def test_health_endpoints(self):
        """Test health check endpoints"""
        print("Testing health check endpoints...")
        
        try:
            # Test Odyssey Server health
            response = requests.get(f"{self.odyssey_server_url}/health")
            response.raise_for_status()
            print(f"Odyssey Server health: {response.json()}")
            
            # Test Health Check Server health
            response = requests.get(f"{self.health_check_server_url}/health")
            response.raise_for_status()
            print(f"Health Check Server health: {response.json()}")
            
            return True
            
        except Exception as e:
            print(f"Health endpoints test failed: {e}")
            return False
            
    def send_sample_sensor_data(self, count: int = 5):
        """Send sample sensor data to test ingestion"""
        print(f"Sending {count} sample sensor data points...")
        
        sample_data = [
            {
                "SensorId": "engine",
                "Time": datetime.now(timezone.utc).isoformat(),
                "Tags": {"uxv_id": "test_vehicle1", "engine_id": "main"},
                "Fields": {"rpm": 2500, "temperature": 85.5}
            },
            {
                "SensorId": "engine",
                "Time": datetime.now(timezone.utc).isoformat(),
                "Tags": {"uxv_id": "test_vehicle2", "engine_id": "main"},
                "Fields": {"rpm": 4500, "temperature": 95.2}  # This should trigger health check
            },
            {
                "SensorId": "system",
                "Time": datetime.now(timezone.utc).isoformat(),
                "Tags": {"uxv_id": "test_vehicle1"},
                "Fields": {"cpu_percent": 75.3, "memory_percent": 60.1}
            },
            {
                "SensorId": "engine",
                "Time": datetime.now(timezone.utc).isoformat(),
                "Tags": {"uxv_id": "test_vehicle2", "engine_id": "main"},
                "Fields": {"rpm": 1800, "temperature": 78.9}
            },
            {
                "SensorId": "system",
                "Time": datetime.now(timezone.utc).isoformat(),
                "Tags": {"uxv_id": "test_vehicle2"},
                "Fields": {"cpu_percent": 45.7, "memory_percent": 55.3}
            }
        ]
        
        success_count = 0
        
        for i, data in enumerate(sample_data[:count]):
            try:
                response = requests.post(
                    f"{self.odyssey_server_url}/sensors",
                    json=data,
                    headers={"Content-Type": "application/json"}
                )
                response.raise_for_status()
                
                result = response.json()
                print(f"Sent sensor data {i+1}: {result}")
                success_count += 1
                
                # Small delay between requests
                time.sleep(0.1)
                
            except Exception as e:
                print(f"Failed to send sensor data {i+1}: {e}")
                
        print(f"Successfully sent {success_count}/{count} sensor data points")
        return success_count == count
        
    def test_performance_metrics(self):
        """Test performance metrics endpoint"""
        print("Testing performance metrics...")
        
        try:
            response = requests.get(f"{self.odyssey_server_url}/metrics")
            response.raise_for_status()
            
            metrics = response.json()
            print(f"Performance metrics: {json.dumps(metrics, indent=2)}")
            return True
            
        except Exception as e:
            print(f"Performance metrics test failed: {e}")
            return False
            
    def test_health_check_results(self):
        """Test health check results after processing"""
        print("Testing health check results...")
        
        # Wait a bit for health check processing
        print("Waiting 3 seconds for health check processing...")
        time.sleep(3)
        
        try:
            # Test getting all health checks
            response = requests.get(f"{self.health_check_server_url}/health-checks")
            response.raise_for_status()
            
            health_checks = response.json()
            print(f"Found {len(health_checks)} health check results")
            
            for hc in health_checks:
                print(f"  - {hc['health_check_id']}: {hc['value']} (group: {hc['group_id']})")
                
            # Test health summary
            response = requests.get(f"{self.health_check_server_url}/summary")
            response.raise_for_status()
            
            summary = response.json()
            print(f"Health summary: {summary}")
            
            return len(health_checks) > 0
            
        except Exception as e:
            print(f"Health check results test failed: {e}")
            return False
            
    async def test_websocket_stream(self, duration: int = 10):
        """Test WebSocket streaming"""
        print(f"Testing WebSocket stream for {duration} seconds...")
        
        try:
            websocket_url = self.odyssey_server_url.replace("http://", "ws://") + "/stream"
            
            async with websockets.connect(websocket_url) as websocket:
                print("Connected to WebSocket stream")
                
                message_count = 0
                start_time = time.time()
                
                while time.time() - start_time < duration:
                    try:
                        # Wait for message with timeout
                        message = await asyncio.wait_for(websocket.recv(), timeout=1.0)
                        message_data = json.loads(message)
                        
                        message_count += 1
                        print(f"  Received message {message_count}: {message_data.get('type', 'unknown')}")
                        
                        # Respond to PING messages
                        if message_data.get("type") == "PING":
                            pong_response = {
                                "type": "PONG",
                                "ping_timestamp": message_data.get("timestamp"),
                                "timestamp": datetime.now(timezone.utc).isoformat()
                            }
                            await websocket.send(json.dumps(pong_response))
                            print("  Sent PONG response")
                            
                    except asyncio.TimeoutError:
                        # No message received, continue
                        pass
                        
                print(f"WebSocket test completed. Received {message_count} messages")
                return True
                
        except Exception as e:
            print(f"WebSocket test failed: {e}")
            return False
            
    async def run_all_tests(self):
        """Run all tests"""
        print("=" * 60)
        print("ODYSSEY HEALTH SYSTEM TEST")
        print("=" * 60)
        
        tests = [
            ("System Info", self.test_system_info),
            ("Health Endpoints", self.test_health_endpoints),
            ("Sensor Data Ingestion", lambda: self.send_sample_sensor_data(5)),
            ("Performance Metrics", self.test_performance_metrics),
            ("Health Check Results", self.test_health_check_results),
        ]
        
        results = []
        
        for test_name, test_func in tests:
            print(f"\n--- {test_name} ---")
            try:
                result = test_func()
                results.append((test_name, result))
            except Exception as e:
                print(f"✗ {test_name} failed with exception: {e}")
                results.append((test_name, False))
                
        # WebSocket test (async)
        print(f"\n--- WebSocket Stream ---")
        try:
            result = await self.test_websocket_stream(5)
            results.append(("WebSocket Stream", result))
        except Exception as e:
            print(f"WebSocket Stream failed with exception: {e}")
            results.append(("WebSocket Stream", False))
            
        # Print summary
        print("\n" + "=" * 60)
        print("TEST SUMMARY")
        print("=" * 60)
        
        passed = 0
        total = len(results)
        
        for test_name, result in results:
            status = "PASS" if result else "FAIL"
            print(f"{test_name}: {status}")
            if result:
                passed += 1
                
        print(f"\nOverall: {passed}/{total} tests passed")
        
        if passed == total:
            print("All tests passed! The Odyssey Health system is working correctly.")
        else:
            print("Some tests failed. Check the system configuration and logs.")
            
        return passed == total


async def main():
    """Main test function"""
    tester = OdysseyHealthTester()
    await tester.run_all_tests()


if __name__ == "__main__":
    asyncio.run(main())
