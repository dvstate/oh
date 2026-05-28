"""
System Health Monitor - Monitors system component health and publishes to Redis.
Uses HTTP health endpoints instead of Docker API for better portability.
"""

from shared.utils.datetime_utils import utc_now_iso
from shared.utils.logging_utils import setup_logging
from shared.models import SystemHealthStatus
from shared.core.redis_manager import RedisManager
import aiohttp
import asyncio
import json
import os
import sys
from datetime import datetime
from typing import List, Optional

# Add shared modules to path
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..'))


class SystemHealthMonitor:
    """
    Monitors system health and publishes results to Redis.
    Checks Redis connectivity and HTTP health endpoints of services.
    """

    def __init__(self):
        self.logger = setup_logging("system-health-monitor")

        # Configuration
        self.redis_url = os.getenv("REDIS_URL", "redis://redis:6379")
        self.odyssey_server_url = os.getenv(
            "ODYSSEY_SERVER_URL", "http://odyssey-server:8000")
        self.influxdb_url = os.getenv("INFLUXDB_URL", "http://influxdb:8087")
        self.health_check_interval = float(
            os.getenv("HEALTH_CHECK_INTERVAL", "30.0"))
        self.health_status_key = "system:health:status"
        self.health_status_ttl = 60  # seconds
        self.http_timeout = 5  # seconds

        # Redis manager
        self.redis_manager = RedisManager(self.redis_url)
        self.redis_client = None

        # HTTP session
        self.http_session = None

        # Control flag
        self.running = False

    async def start(self):
        """Start the health monitor"""
        self.logger.info("Starting System Health Monitor")

        try:
            # Connect to Redis
            await self.redis_manager.connect()
            self.redis_client = self.redis_manager.redis_client
            self.logger.info("Connected to Redis")

            # Create HTTP session
            timeout = aiohttp.ClientTimeout(total=self.http_timeout)
            self.http_session = aiohttp.ClientSession(timeout=timeout)
            self.logger.info("HTTP session created")

            # Start monitoring loop
            self.running = True
            await self.monitoring_loop()

        except Exception as e:
            self.logger.error(f"Failed to start health monitor: {e}")
            raise

    async def stop(self):
        """Stop the health monitor"""
        self.logger.info("Stopping System Health Monitor")
        self.running = False

        # Disconnect from Redis
        if self.redis_manager:
            await self.redis_manager.disconnect()

        # Close HTTP session
        if self.http_session:
            await self.http_session.close()

    async def monitoring_loop(self):
        """Main monitoring loop"""
        self.logger.info(
            f"Starting monitoring loop (interval: {self.health_check_interval}s)")

        while self.running:
            try:
                # Perform health checks
                health_status = await self.check_system_health()

                # Publish health status to Redis
                await self.publish_health_status(health_status)

                # Log summary
                self.logger.info(
                    f"Health check complete: status={health_status.status}, "
                    f"messages={len(health_status.messages)}"
                )

                # Wait for next check
                await asyncio.sleep(self.health_check_interval)

            except Exception as e:
                self.logger.error(
                    f"Error in monitoring loop: {e}", exc_info=True)
                await asyncio.sleep(5.0)  # Wait before retrying

    async def check_system_health(self) -> SystemHealthStatus:
        """
        Check system health by verifying Redis and HTTP endpoints.
        Returns SystemHealthStatus object.
        """
        messages = []
        all_healthy = True

        # Check Redis connectivity
        redis_healthy = await self.check_redis_health()
        if not redis_healthy:
            all_healthy = False
            messages.append("Redis connection failed")
        else:
            self.logger.debug("✓ Redis is healthy")

        # Check Odyssey Server
        odyssey_healthy, odyssey_message = await self.check_http_endpoint(
            f"{self.odyssey_server_url}/system/health",
            "Odyssey Server"
        )
        if not odyssey_healthy:
            all_healthy = False
            messages.append(odyssey_message)
        else:
            self.logger.debug(f"✓ {odyssey_message}")

        # Check InfluxDB
        influx_healthy, influx_message = await self.check_http_endpoint(
            f"{self.influxdb_url}/ping",
            "InfluxDB"
        )
        if not influx_healthy:
            all_healthy = False
            messages.append(influx_message)
        else:
            self.logger.debug(f"✓ {influx_message}")

        # Determine overall status
        status = "healthy" if all_healthy else "unhealthy"

        # Create health status object
        health_status = SystemHealthStatus(
            status=status,
            messages=messages if messages else ["All services healthy"],
            lastChecked=utc_now_iso()
        )

        return health_status

    async def check_redis_health(self) -> bool:
        """
        Check Redis health by attempting a PING command.
        Returns True if healthy, False otherwise.
        """
        try:
            if not self.redis_client:
                self.logger.error("Redis client not initialized")
                return False

            # Attempt PING command
            result = await self.redis_client.ping()
            return result is True

        except Exception as e:
            self.logger.error(f"Redis health check failed: {e}")
            return False

    async def check_http_endpoint(self, url: str, service_name: str) -> tuple[bool, str]:
        """
        Check HTTP endpoint health.
        Returns tuple of (is_healthy, message).
        """
        try:
            if not self.http_session:
                return False, f"{service_name}: HTTP session not available"

            async with self.http_session.get(url) as response:
                # Accept 200 OK and 204 No Content as healthy responses
                if response.status in (200, 204):
                    return True, f"{service_name} is healthy"
                else:
                    return False, f"{service_name} returned status {response.status}"

        except aiohttp.ClientConnectorError as e:
            self.logger.error(f"{service_name} connection error: {e}")
            return False, f"{service_name} connection failed"
        except asyncio.TimeoutError:
            self.logger.error(f"{service_name} timeout")
            return False, f"{service_name} timeout"
        except Exception as e:
            self.logger.error(f"{service_name} health check error: {e}")
            return False, f"{service_name} error: {str(e)}"

    async def publish_health_status(self, health_status: SystemHealthStatus):
        """
        Publish health status to Redis with TTL.
        Key: system:health:status
        TTL: 60 seconds
        """
        try:
            if not self.redis_client:
                self.logger.error("Redis client not initialized")
                return

            # Serialize health status to JSON
            health_json = health_status.model_dump_json()

            # Set in Redis with TTL
            await self.redis_client.set(
                self.health_status_key,
                health_json,
                ex=self.health_status_ttl
            )

            self.logger.debug(
                f"Published health status to Redis: {self.health_status_key}")

        except Exception as e:
            self.logger.error(f"Failed to publish health status: {e}")


async def main():
    """Main entry point"""
    monitor = SystemHealthMonitor()

    try:
        await monitor.start()
    except KeyboardInterrupt:
        print("\nShutdown requested...")
    except Exception as e:
        print(f"Monitor error: {e}")
    finally:
        await monitor.stop()


if __name__ == "__main__":
    asyncio.run(main())
