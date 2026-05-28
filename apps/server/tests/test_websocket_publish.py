#!/usr/bin/env python3
"""Minimal WebSocket sensor publish test. This does NOT use the Publisher class."""
import asyncio
import json
import sys
from datetime import datetime, timezone
import websockets

async def main(server_url: str):
    uri = f"{server_url}/sensors/ws"
    print(f"Connecting to {uri}...")
    async with websockets.connect(uri) as ws:
        # Wait for AUTH_RESULT
        auth = json.loads(await ws.recv())
        print(f"Auth: {auth}")
        
        # Send test sensor data
        msg = {"type": "SENSOR_DATA", "data": {
            "SensorId": "test_sensor",
            "Time": datetime.now(timezone.utc).isoformat(),
            "Tags": {"source": "ws_test"},
            "Fields": {"value": 42}
        }}
        await ws.send(json.dumps(msg))
        print(f"Sent: {msg}")
        
        # Wait for ACK
        ack = json.loads(await ws.recv())
        print(f"ACK: {ack}")

if __name__ == "__main__":
    url = sys.argv[1] if len(sys.argv) > 1 else "ws://localhost:8000"
    asyncio.run(main(url))
