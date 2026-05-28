#!/usr/bin/env python3
"""
Publisher Simulator - Web-based UI for simulating sensor data publishers.

This tool provides an interactive web interface for testing the Odyssey Health
system by simulating sensor data publishers with controllable values.
"""

from shared.publishers import Publisher, generate_key_pair
from shared.models import ServerMission, PublisherConfig, Sensor, SensorField
from shared.utils.datetime_utils import utc_now
import uvicorn
from pydantic import BaseModel, Field
from fastapi.responses import HTMLResponse, FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi import FastAPI, HTTPException, Request
import asyncio
import json
import os
import sys
import webbrowser
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Union
from dataclasses import dataclass, field, asdict
import logging

# Add parent directories to path for imports BEFORE importing shared modules
sys.path.insert(0, str(Path(__file__).parent.parent.parent))


# Import shared modules (must come after sys.path modification)


# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger("publisher-simulator")

# ============================================================================
# Configuration Models
# ============================================================================


class FieldConfig(BaseModel):
    """Configuration for a single sensor field"""
    fieldId: str
    value: Union[int, float, str, bool, List[Any]]
    type: str  # "int", "float", "string", "bool", "array"


class SensorConfig(BaseModel):
    """Configuration for a single sensor"""
    sensorId: str
    enabled: bool = True
    tags: Dict[str, str] = Field(default_factory=dict)
    fields: List[FieldConfig] = Field(default_factory=list)


# Default server URL - can be overridden by environment variable
DEFAULT_SERVER_URL = os.environ.get(
    "ODYSSEY_SERVER_URL", "http://localhost:8000")


class SimulationConfig(BaseModel):
    """Complete simulation configuration"""
    serverUrl: str = DEFAULT_SERVER_URL
    publisherId: str = "data_simulator"
    publishRateHz: float = 1.0
    sensors: List[SensorConfig] = Field(default_factory=list)


class SimulatorStatus(BaseModel):
    """Current status of the simulator"""
    isRunning: bool = False
    publishedCount: int = 0
    errorCount: int = 0
    lastPublishTime: Optional[str] = None
    startTime: Optional[str] = None
    serverConnected: bool = False
    currentConfig: Optional[SimulationConfig] = None


# ============================================================================
# Simulator State
# ============================================================================

@dataclass
class SimulatorState:
    """Maintains the state of the simulator"""
    config: SimulationConfig = field(default_factory=SimulationConfig)
    is_running: bool = False
    published_count: int = 0
    error_count: int = 0
    last_publish_time: Optional[datetime] = None
    start_time: Optional[datetime] = None
    publisher: Optional[Publisher] = None
    publish_task: Optional[asyncio.Task] = None

    def get_status(self) -> SimulatorStatus:
        return SimulatorStatus(
            isRunning=self.is_running,
            publishedCount=self.published_count,
            errorCount=self.error_count,
            lastPublishTime=self.last_publish_time.isoformat(
            ) if self.last_publish_time else None,
            startTime=self.start_time.isoformat() if self.start_time else None,
            serverConnected=self.publisher is not None,
            currentConfig=self.config
        )


# Global state
state = SimulatorState()

# ============================================================================
# FastAPI Application
# ============================================================================

app = FastAPI(
    title="Publisher Simulator",
    description="Web-based sensor data publisher simulator for Odyssey Health",
    version="1.0.0"
)

# Serve static files
static_dir = Path(__file__).parent / "static"
app.mount("/static", StaticFiles(directory=str(static_dir)), name="static")

# ============================================================================
# API Endpoints
# ============================================================================


@app.get("/", response_class=HTMLResponse)
async def root():
    """Serve the main HTML page"""
    index_path = static_dir / "index.html"
    if index_path.exists():
        return FileResponse(index_path)
    return HTMLResponse("<h1>Publisher Simulator</h1><p>Static files not found.</p>")


@app.get("/api/status")
async def get_status() -> SimulatorStatus:
    """Get current simulator status"""
    return state.get_status()


@app.get("/api/config")
async def get_config() -> SimulationConfig:
    """Get current simulation configuration"""
    return state.config


@app.put("/api/config")
async def update_config(config: SimulationConfig):
    """Update entire simulation configuration"""
    # If running, stop first
    if state.is_running:
        await stop_publishing()

    state.config = config
    logger.info(f"Configuration updated: {len(config.sensors)} sensors")
    return {"success": True, "message": "Configuration updated"}


@app.get("/api/config/files")
async def list_config_files():
    """List saved configuration files"""
    configs_dir = Path(__file__).parent / "configs"
    configs_dir.mkdir(exist_ok=True)

    files = []
    for f in configs_dir.glob("*.json"):
        stat = f.stat()
        files.append({
            "name": f.stem,
            "filename": f.name,
            "size": stat.st_size,
            "modified": datetime.fromtimestamp(stat.st_mtime).isoformat()
        })

    return {"files": sorted(files, key=lambda x: x["modified"], reverse=True)}


@app.post("/api/config/load")
async def load_config(request: Request):
    """Load configuration from a saved file"""
    data = await request.json()
    filename = data.get("filename")

    if not filename:
        raise HTTPException(status_code=400, detail="Filename required")

    config_path = Path(__file__).parent / "configs" / filename
    if not config_path.exists():
        raise HTTPException(
            status_code=404, detail=f"Config file not found: {filename}")

    try:
        with open(config_path) as f:
            config_data = json.load(f)

        state.config = SimulationConfig(**config_data)
        logger.info(f"Loaded configuration from {filename}")
        return {"success": True, "config": state.config}

    except Exception as e:
        raise HTTPException(
            status_code=400, detail=f"Error loading config: {str(e)}")


@app.post("/api/config/save")
async def save_config(request: Request):
    """Save current configuration to a file"""
    data = await request.json()
    name = data.get("name", "simulation")

    # Sanitize filename
    safe_name = "".join(c for c in name if c.isalnum() or c in "-_").strip()
    if not safe_name:
        safe_name = "simulation"

    configs_dir = Path(__file__).parent / "configs"
    configs_dir.mkdir(exist_ok=True)

    config_path = configs_dir / f"{safe_name}.json"

    try:
        with open(config_path, "w") as f:
            json.dump(state.config.model_dump(), f, indent=2)

        logger.info(f"Saved configuration to {config_path}")
        return {"success": True, "filename": f"{safe_name}.json"}

    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error saving config: {str(e)}")


@app.post("/api/config/from-mission")
async def generate_from_mission(request: Request):
    """Generate simulation config from a mission JSON file"""
    try:
        mission_data = await request.json()

        # Handle export wrapper format (e.g., from Odyssey Manager export)
        # The exported file may have structure: { exportVersion: "1.0", mission: {...} }
        if "exportVersion" in mission_data:
            logger.info(
                "Detected export wrapper format, extracting mission data...")
            if "mission" in mission_data:
                mission_data = mission_data["mission"]
            elif "serverMission" in mission_data:
                mission_data = mission_data["serverMission"]
            elif "data" in mission_data:
                mission_data = mission_data["data"]
            else:
                raise ValueError(
                    "Export file detected but could not find mission data. "
                    "Expected 'mission', 'serverMission', or 'data' field inside export wrapper."
                )

        # Extract publishers from various mission structures
        publishers = []
        first_publisher_id = None

        # Check for nested server structure: mission.servers[].publishers[]
        if "servers" in mission_data and isinstance(mission_data["servers"], list):
            logger.info(
                "Detected nested server structure, extracting publishers from servers...")
            for server in mission_data["servers"]:
                if "publishers" in server and isinstance(server["publishers"], list):
                    for pub_data in server["publishers"]:
                        publishers.append(pub_data)
                        if first_publisher_id is None:
                            first_publisher_id = pub_data.get("id")

        # Also check for direct publishers at mission level
        if "publishers" in mission_data and isinstance(mission_data["publishers"], list):
            for pub_data in mission_data["publishers"]:
                publishers.append(pub_data)
                if first_publisher_id is None:
                    first_publisher_id = pub_data.get("id")

        if not publishers:
            raise ValueError(
                "No publishers found in mission. Expected either 'mission.publishers' "
                "or 'mission.servers[].publishers' structure."
            )

        logger.info(f"Found {len(publishers)} publisher(s)")

        # Extract sensors from publishers
        sensors = []
        for pub_data in publishers:
            pub_id = pub_data.get("id", "unknown")
            pub_sensors = pub_data.get("sensors", [])

            for sensor_data in pub_sensors:
                sensor_id = sensor_data.get("id", "unknown")
                sensor_fields = sensor_data.get("fields", [])
                sensor_tags = sensor_data.get("tags", [])

                # Generate field configs
                field_configs = []
                for field_def in sensor_fields:
                    field_id = field_def.get("id", "unknown")
                    field_type = field_def.get("type", "FLOAT")
                    default_value = _get_default_value(field_type)
                    field_configs.append(FieldConfig(
                        fieldId=field_id,
                        value=default_value,
                        type=field_type.lower()
                    ))

                # Generate tags with default values
                tags = {}
                for tag_def in sensor_tags:
                    tag_id = tag_def.get("id", "")
                    tag_values = tag_def.get("values", [])
                    if tag_values:
                        tags[tag_id] = tag_values[0]  # Use first allowed value
                    else:
                        tags[tag_id] = ""

                sensors.append(SensorConfig(
                    sensorId=sensor_id,
                    enabled=True,
                    tags=tags,
                    fields=field_configs
                ))

                logger.info(
                    f"  Added sensor '{sensor_id}' from publisher '{pub_id}' with {len(field_configs)} fields")

        # Update config with new sensors
        state.config.sensors = sensors
        if first_publisher_id:
            state.config.publisherId = first_publisher_id

        logger.info(
            f"Generated config from mission: {len(sensors)} sensors total")
        return {"success": True, "config": state.config, "sensorCount": len(sensors)}

    except Exception as e:
        logger.error(f"Error parsing mission: {e}")
        raise HTTPException(
            status_code=400, detail=f"Error parsing mission: {str(e)}")


@app.post("/api/config/delete")
async def delete_config(request: Request):
    """Delete a saved configuration file"""
    data = await request.json()
    filename = data.get("filename")

    if not filename:
        raise HTTPException(status_code=400, detail="Filename required")

    config_path = Path(__file__).parent / "configs" / filename
    if not config_path.exists():
        raise HTTPException(
            status_code=404, detail=f"Config file not found: {filename}")

    try:
        config_path.unlink()
        logger.info(f"Deleted configuration: {filename}")
        return {"success": True}
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error deleting config: {str(e)}")


@app.post("/api/publish/start")
async def start_publishing():
    """Start the publishing loop"""
    if state.is_running:
        return {"success": False, "message": "Already running"}

    if not state.config.sensors:
        raise HTTPException(status_code=400, detail="No sensors configured")

    # Initialize publisher
    try:
        keys_dir = Path(__file__).parent.parent / "keys"
        keys_dir.mkdir(exist_ok=True)

        private_key_path = keys_dir / f"{state.config.publisherId}_private.pem"

        # Generate keys if they don't exist
        if not private_key_path.exists():
            logger.info(
                f"Generating RSA key pair for publisher '{state.config.publisherId}'...")
            generate_key_pair(state.config.publisherId, keys_dir=str(keys_dir))

        state.publisher = Publisher(
            server_url=state.config.serverUrl,
            publisher_id=state.config.publisherId,
            private_key_path=str(private_key_path),
            use_websocket=True
        )

    except Exception as e:
        logger.error(f"Error initializing publisher: {e}")
        raise HTTPException(
            status_code=500, detail=f"Error initializing publisher: {str(e)}")

    # Start publishing task
    state.is_running = True
    state.start_time = utc_now()
    state.published_count = 0
    state.error_count = 0
    state.publish_task = asyncio.create_task(_publishing_loop())

    logger.info(f"Started publishing at {state.config.publishRateHz} Hz")
    return {"success": True, "message": "Publishing started"}


@app.post("/api/publish/stop")
async def stop_publishing():
    """Stop the publishing loop"""
    if not state.is_running:
        return {"success": False, "message": "Not running"}

    state.is_running = False

    # Cancel task
    if state.publish_task:
        state.publish_task.cancel()
        try:
            await state.publish_task
        except asyncio.CancelledError:
            pass
        state.publish_task = None

    # Close publisher
    if state.publisher:
        await state.publisher.close()
        state.publisher = None

    logger.info("Publishing stopped")
    return {"success": True, "message": "Publishing stopped"}


@app.put("/api/sensors/{sensor_id}/enabled")
async def set_sensor_enabled(sensor_id: str, request: Request):
    """Enable or disable a sensor"""
    data = await request.json()
    enabled = data.get("enabled", True)

    for sensor in state.config.sensors:
        if sensor.sensorId == sensor_id:
            sensor.enabled = enabled
            return {"success": True, "sensorId": sensor_id, "enabled": enabled}

    raise HTTPException(
        status_code=404, detail=f"Sensor not found: {sensor_id}")


@app.put("/api/sensors/{sensor_id}/field/{field_id}")
async def set_sensor_field_value(sensor_id: str, field_id: str, request: Request):
    """Update a sensor field value"""
    data = await request.json()
    value = data.get("value")

    for sensor in state.config.sensors:
        if sensor.sensorId == sensor_id:
            for field in sensor.fields:
                if field.fieldId == field_id:
                    field.value = value
                    return {"success": True, "sensorId": sensor_id, "fieldId": field_id, "value": value}
            raise HTTPException(
                status_code=404, detail=f"Field not found: {field_id}")

    raise HTTPException(
        status_code=404, detail=f"Sensor not found: {sensor_id}")


@app.put("/api/sensors/{sensor_id}/tags")
async def set_sensor_tags(sensor_id: str, request: Request):
    """Update sensor tags"""
    data = await request.json()
    tags = data.get("tags", {})

    for sensor in state.config.sensors:
        if sensor.sensorId == sensor_id:
            sensor.tags = tags
            return {"success": True, "sensorId": sensor_id, "tags": tags}

    raise HTTPException(
        status_code=404, detail=f"Sensor not found: {sensor_id}")


@app.post("/api/sensors/bulk-enable")
async def bulk_enable_sensors(request: Request):
    """Enable or disable multiple sensors at once"""
    data = await request.json()
    sensor_ids = data.get("sensorIds", [])
    enabled = data.get("enabled", True)

    updated = 0
    for sensor in state.config.sensors:
        if sensor.sensorId in sensor_ids:
            sensor.enabled = enabled
            updated += 1

    return {"success": True, "updated": updated, "enabled": enabled}


@app.post("/api/sensors/enable-all")
async def enable_all_sensors():
    """Enable all sensors"""
    for sensor in state.config.sensors:
        sensor.enabled = True
    return {"success": True, "count": len(state.config.sensors)}


@app.post("/api/sensors/disable-all")
async def disable_all_sensors():
    """Disable all sensors"""
    for sensor in state.config.sensors:
        sensor.enabled = False
    return {"success": True, "count": len(state.config.sensors)}


# ============================================================================
# Helper Functions
# ============================================================================

def _get_default_value(field_type: str) -> Union[int, float, str, bool, List]:
    """Get default value based on field type"""
    type_lower = field_type.lower()
    if type_lower in ("int", "integer"):
        return 0
    elif type_lower in ("float", "double", "number"):
        return 0.0
    elif type_lower in ("string", "str"):
        return ""
    elif type_lower in ("bool", "boolean"):
        return False
    elif type_lower in ("array", "list"):
        return []
    else:
        return 0  # Default to numeric


async def _publishing_loop():
    """Main publishing loop"""
    interval = 1.0 / state.config.publishRateHz if state.config.publishRateHz > 0 else 1.0

    while state.is_running:
        try:
            # Publish all enabled sensors
            for sensor in state.config.sensors:
                if not sensor.enabled or not state.is_running:
                    continue

                # Build fields list
                fields = [(f.fieldId, f.value) for f in sensor.fields]

                # Build tags list
                tags = list(sensor.tags.items()) if sensor.tags else None

                # Publish
                result = await state.publisher.publish_data(
                    sensor_id=sensor.sensorId,
                    fields=fields,
                    tags=tags
                )

                if result.success:
                    state.published_count += 1
                else:
                    state.error_count += 1
                    logger.warning(
                        f"Publish failed for {sensor.sensorId}: {result.message}")

                state.last_publish_time = utc_now()

            # Wait for next interval
            await asyncio.sleep(interval)

        except asyncio.CancelledError:
            break
        except Exception as e:
            logger.error(f"Error in publishing loop: {e}")
            state.error_count += 1
            await asyncio.sleep(1)  # Back off on error


# ============================================================================
# Main Entry Point
# ============================================================================

def main():
    """Main entry point"""
    import argparse

    parser = argparse.ArgumentParser(description="Publisher Simulator Web UI")
    parser.add_argument("--host", default="127.0.0.1",
                        help="Host to bind to (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8080,
                        help="Port to bind to (default: 8080)")
    parser.add_argument("--no-browser", action="store_true",
                        help="Don't open browser automatically")

    args = parser.parse_args()

    # Open browser
    if not args.no_browser:
        url = f"http://{args.host}:{args.port}"
        print(f"\n🚀 Opening Publisher Simulator at {url}\n")
        webbrowser.open(url)

    # Run server
    uvicorn.run(app, host=args.host, port=args.port, log_level="info")


if __name__ == "__main__":
    main()
