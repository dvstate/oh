"""
Service layer for Data Management API.
Handles InfluxDB operations, archive management, and database reset.
"""

import asyncio
import gzip
import hashlib
import json
import os
import secrets
import shutil
import tarfile
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional, List, Dict, Any, Tuple
import logging

from influxdb_client import InfluxDBClient
from influxdb_client.client.write_api import SYNCHRONOUS

from shared.core.redis_manager import RedisManager
from .models import (
    InfluxDBStatus, DataSummary, RetentionPolicy,
    MeasurementInfo, MeasurementListResponse,
    ArchiveRequest, ArchiveTask, ArchiveTaskStatus, ArchiveResult,
    ArchiveMetadata, ArchiveTaskSummary, ArchiveTaskListResponse,
    ArchiveListResponse, CompressionType, TimeRange,
    ResetTokenRequest, ResetResult,
)

logger = logging.getLogger(__name__)


def format_bytes(size_bytes: int) -> str:
    """Convert bytes to human readable format."""
    for unit in ['B', 'KB', 'MB', 'GB', 'TB']:
        if size_bytes < 1024.0:
            return f"{size_bytes:.2f} {unit}"
        size_bytes /= 1024.0
    return f"{size_bytes:.2f} PB"


class InfluxDBService:
    """
    Service for InfluxDB database operations.
    Handles status queries, measurement info, and data operations.
    """

    def __init__(self, influxdb_url: str, influxdb_token: str,
                 influxdb_org: str, influxdb_bucket: str):
        self.url = influxdb_url
        self.token = influxdb_token
        self.org = influxdb_org
        self.bucket = influxdb_bucket
        self._client: Optional[InfluxDBClient] = None

    @property
    def client(self) -> InfluxDBClient:
        """Get or create InfluxDB client."""
        if self._client is None:
            self._client = InfluxDBClient(
                url=self.url,
                token=self.token,
                org=self.org
            )
        return self._client

    async def get_status(self) -> InfluxDBStatus:
        """Get comprehensive InfluxDB status."""
        try:
            # Check health
            health = self.client.health()
            connection_status = "connected" if health.status == "pass" else "disconnected"

            # Get version
            version = health.version if hasattr(health, 'version') else None

            # Get data summary
            data_summary = await self._get_data_summary()

            # Get retention policy
            retention_policy = await self._get_retention_policy()

            return InfluxDBStatus(
                connection_status=connection_status,
                health=health.status,
                version=version,
                organization=self.org,
                bucket=self.bucket,
                data_summary=data_summary,
                retention_policy=retention_policy
            )
        except Exception as e:
            logger.error(f"Failed to get InfluxDB status: {e}")
            return InfluxDBStatus(
                connection_status="error",
                health="fail",
                organization=self.org,
                bucket=self.bucket
            )

    async def _get_data_summary(self) -> DataSummary:
        """Get summary of data in the bucket."""
        try:
            query_api = self.client.query_api()

            # Get measurements
            measurements_query = f'''
                import "influxdata/influxdb/schema"
                schema.measurements(bucket: "{self.bucket}")
            '''
            measurements_result = query_api.query(
                measurements_query, org=self.org)
            measurements = []
            for table in measurements_result:
                for record in table.records:
                    measurements.append(record.get_value())

            # Get oldest timestamp
            oldest_query = f'''
                from(bucket: "{self.bucket}")
                    |> range(start: 0)
                    |> first()
                    |> keep(columns: ["_time"])
            '''
            oldest_result = query_api.query(oldest_query, org=self.org)
            oldest_timestamp = None
            for table in oldest_result:
                for record in table.records:
                    if oldest_timestamp is None or record.get_time() < oldest_timestamp:
                        oldest_timestamp = record.get_time()

            # Get newest timestamp
            newest_query = f'''
                from(bucket: "{self.bucket}")
                    |> range(start: 0)
                    |> last()
                    |> keep(columns: ["_time"])
            '''
            newest_result = query_api.query(newest_query, org=self.org)
            newest_timestamp = None
            for table in newest_result:
                for record in table.records:
                    if newest_timestamp is None or record.get_time() > newest_timestamp:
                        newest_timestamp = record.get_time()

            # Estimate record count (approximate)
            count_query = f'''
                from(bucket: "{self.bucket}")
                    |> range(start: 0)
                    |> count()
                    |> group()
                    |> sum()
            '''
            count_result = query_api.query(count_query, org=self.org)
            record_count = 0
            for table in count_result:
                for record in table.records:
                    record_count += record.get_value() or 0

            # Get storage size from bucket stats if available
            buckets_api = self.client.buckets_api()
            bucket_info = buckets_api.find_bucket_by_name(self.bucket)
            storage_size = 0
            if bucket_info and hasattr(bucket_info, 'retention_rules'):
                # Note: InfluxDB OSS doesn't expose storage size directly
                # This is an approximation
                pass

            return DataSummary(
                oldest_record_timestamp=oldest_timestamp,
                newest_record_timestamp=newest_timestamp,
                record_count_estimate=record_count,
                storage_size_bytes=storage_size,
                storage_size_human=format_bytes(storage_size),
                measurement_count=len(measurements),
                measurements=measurements
            )
        except Exception as e:
            logger.error(f"Failed to get data summary: {e}")
            return DataSummary()

    async def _get_retention_policy(self) -> RetentionPolicy:
        """Get bucket retention policy."""
        try:
            buckets_api = self.client.buckets_api()
            bucket = buckets_api.find_bucket_by_name(self.bucket)
            if bucket and bucket.retention_rules:
                rule = bucket.retention_rules[0]
                duration_seconds = rule.every_seconds
                if duration_seconds == 0:
                    duration = "infinite"
                else:
                    days = duration_seconds // 86400
                    duration = f"{days}d"
                return RetentionPolicy(
                    duration=duration,
                    shard_group_duration=rule.shard_group_duration_seconds
                    if hasattr(rule, 'shard_group_duration_seconds') else None
                )
            return RetentionPolicy()
        except Exception as e:
            logger.error(f"Failed to get retention policy: {e}")
            return RetentionPolicy()

    async def get_measurements(self) -> MeasurementListResponse:
        """Get detailed information about all measurements."""
        try:
            query_api = self.client.query_api()

            # Get all measurements
            measurements_query = f'''
                import "influxdata/influxdb/schema"
                schema.measurements(bucket: "{self.bucket}")
            '''
            measurements_result = query_api.query(
                measurements_query, org=self.org)

            measurements = []
            for table in measurements_result:
                for record in table.records:
                    measurement_name = record.get_value()
                    info = await self._get_measurement_info(measurement_name)
                    measurements.append(info)

            return MeasurementListResponse(
                measurements=measurements,
                total_count=len(measurements)
            )
        except Exception as e:
            logger.error(f"Failed to get measurements: {e}")
            return MeasurementListResponse()

    async def _get_measurement_info(self, measurement_name: str) -> MeasurementInfo:
        """Get detailed info for a specific measurement."""
        try:
            query_api = self.client.query_api()

            # Get field keys
            field_query = f'''
                import "influxdata/influxdb/schema"
                schema.measurementFieldKeys(
                    bucket: "{self.bucket}",
                    measurement: "{measurement_name}"
                )
            '''
            field_result = query_api.query(field_query, org=self.org)
            field_keys = []
            for table in field_result:
                for record in table.records:
                    field_keys.append(record.get_value())

            # Get tag keys
            tag_query = f'''
                import "influxdata/influxdb/schema"
                schema.measurementTagKeys(
                    bucket: "{self.bucket}",
                    measurement: "{measurement_name}"
                )
            '''
            tag_result = query_api.query(tag_query, org=self.org)
            tag_keys = []
            for table in tag_result:
                for record in table.records:
                    tag_keys.append(record.get_value())

            # Get count and time range
            stats_query = f'''
                from(bucket: "{self.bucket}")
                    |> range(start: 0)
                    |> filter(fn: (r) => r._measurement == "{measurement_name}")
                    |> count()
            '''
            stats_result = query_api.query(stats_query, org=self.org)
            record_count = 0
            for table in stats_result:
                for record in table.records:
                    record_count += record.get_value() or 0

            # Get time range
            time_query = f'''
                from(bucket: "{self.bucket}")
                    |> range(start: 0)
                    |> filter(fn: (r) => r._measurement == "{measurement_name}")
                    |> first()
                    |> keep(columns: ["_time"])
            '''
            time_result = query_api.query(time_query, org=self.org)
            oldest_timestamp = None
            for table in time_result:
                for record in table.records:
                    oldest_timestamp = record.get_time()
                    break

            last_query = f'''
                from(bucket: "{self.bucket}")
                    |> range(start: 0)
                    |> filter(fn: (r) => r._measurement == "{measurement_name}")
                    |> last()
                    |> keep(columns: ["_time"])
            '''
            last_result = query_api.query(last_query, org=self.org)
            newest_timestamp = None
            for table in last_result:
                for record in table.records:
                    newest_timestamp = record.get_time()
                    break

            return MeasurementInfo(
                name=measurement_name,
                record_count=record_count,
                oldest_timestamp=oldest_timestamp,
                newest_timestamp=newest_timestamp,
                field_keys=field_keys,
                tag_keys=tag_keys
            )
        except Exception as e:
            logger.error(
                f"Failed to get measurement info for {measurement_name}: {e}")
            return MeasurementInfo(name=measurement_name)

    async def delete_all_data(self) -> Tuple[int, int]:
        """
        Delete all data from the bucket.
        Returns (measurement_count, record_count_estimate).
        """
        try:
            query_api = self.client.query_api()
            delete_api = self.client.delete_api()

            # Get measurements and count first
            measurements_query = f'''
                import "influxdata/influxdb/schema"
                schema.measurements(bucket: "{self.bucket}")
            '''
            measurements_result = query_api.query(
                measurements_query, org=self.org)
            measurements = []
            for table in measurements_result:
                for record in table.records:
                    measurements.append(record.get_value())

            # Estimate record count
            count_query = f'''
                from(bucket: "{self.bucket}")
                    |> range(start: 0)
                    |> count()
                    |> group()
                    |> sum()
            '''
            count_result = query_api.query(count_query, org=self.org)
            record_count = 0
            for table in count_result:
                for record in table.records:
                    record_count += record.get_value() or 0

            # Delete all data
            delete_api.delete(
                start=datetime(1970, 1, 1, tzinfo=timezone.utc),
                stop=datetime.now(timezone.utc) + timedelta(days=1),
                predicate='_measurement != ""',
                bucket=self.bucket,
                org=self.org
            )

            return len(measurements), record_count
        except Exception as e:
            logger.error(f"Failed to delete all data: {e}")
            raise

    async def export_data(
        self,
        measurements: Optional[List[str]] = None,
        time_range: Optional[TimeRange] = None
    ) -> List[Dict[str, Any]]:
        """
        Export data from InfluxDB.
        Returns list of records as dictionaries.
        """
        try:
            query_api = self.client.query_api()

            # Build time range
            start = "0"
            stop = "now()"
            if time_range:
                if time_range.start:
                    start = time_range.start.isoformat()
                if time_range.stop:
                    stop = time_range.stop.isoformat()

            # Build measurement filter
            measurement_filter = ""
            if measurements:
                conditions = [f'r._measurement == "{m}"' for m in measurements]
                measurement_filter = f'|> filter(fn: (r) => {" or ".join(conditions)})'

            query = f'''
                from(bucket: "{self.bucket}")
                    |> range(start: {start}, stop: {stop})
                    {measurement_filter}
            '''

            result = query_api.query(query, org=self.org)
            records = []
            for table in result:
                for record in table.records:
                    records.append({
                        "time": record.get_time().isoformat(),
                        "measurement": record.get_measurement(),
                        "field": record.get_field(),
                        "value": record.get_value(),
                        "tags": {k: v for k, v in record.values.items()
                                 if k not in ['_time', '_measurement', '_field', '_value', 'result', 'table']}
                    })
            return records
        except Exception as e:
            logger.error(f"Failed to export data: {e}")
            raise

    def close(self):
        """Close the InfluxDB client."""
        if self._client:
            self._client.close()
            self._client = None


class ArchiveService:
    """
    Service for managing archive tasks and completed archives.
    Uses Redis for task state persistence and local filesystem for archive storage.
    """

    TASK_PREFIX = "archive_task:"
    TASK_INDEX = "archive_tasks_index"
    ARCHIVE_PREFIX = "archive:"
    ARCHIVE_INDEX = "archives_index"
    RESET_TOKEN_PREFIX = "reset_token:"

    def __init__(self, redis_manager: RedisManager, influxdb_service: InfluxDBService,
                 archive_path: str = "/archives"):
        self.redis = redis_manager
        self.influxdb = influxdb_service
        self.archive_path = Path(archive_path)
        self.archive_path.mkdir(parents=True, exist_ok=True)

        # Track running tasks
        self._running_tasks: Dict[str, asyncio.Task] = {}

    # =========================================================================
    # Archive Task Management
    # =========================================================================

    async def create_archive_task(self, request: ArchiveRequest) -> ArchiveTask:
        """Create a new archive task and start processing in background."""
        task_id = f"archive-{secrets.token_hex(8)}"
        now = datetime.now(timezone.utc)

        task = ArchiveTask(
            task_id=task_id,
            archive_name=request.archive_name,
            status=ArchiveTaskStatus.PENDING,
            progress_percent=0,
            current_step="Initializing archive task",
            started_at=now,
            parameters=request
        )

        # Store task state
        await self._save_task(task)

        # Start background processing
        bg_task = asyncio.create_task(self._execute_archive(task))
        self._running_tasks[task_id] = bg_task

        logger.info(
            f"Created archive task {task_id} for '{request.archive_name}'")
        return task

    async def get_task(self, task_id: str) -> Optional[ArchiveTask]:
        """Get archive task by ID."""
        data = await self.redis.redis_client.get(f"{self.TASK_PREFIX}{task_id}")
        if data:
            return ArchiveTask.model_validate_json(data)
        return None

    async def list_tasks(
        self,
        status_filter: Optional[ArchiveTaskStatus] = None,
        limit: int = 50,
        include_completed: bool = True
    ) -> ArchiveTaskListResponse:
        """List archive tasks with optional filtering."""
        # Get all task IDs from index
        task_ids = await self.redis.redis_client.zrevrange(self.TASK_INDEX, 0, -1)

        tasks = []
        summary = {s.value: 0 for s in ArchiveTaskStatus}

        for task_id_bytes in task_ids:
            task_id = task_id_bytes if isinstance(
                task_id_bytes, str) else task_id_bytes.decode()
            task = await self.get_task(task_id)
            if task:
                summary[task.status.value] += 1

                # Apply filters
                if status_filter and task.status != status_filter:
                    continue
                if not include_completed and task.status == ArchiveTaskStatus.COMPLETED:
                    continue

                if len(tasks) < limit:
                    tasks.append(ArchiveTaskSummary(
                        task_id=task.task_id,
                        archive_name=task.archive_name,
                        status=task.status,
                        progress_percent=task.progress_percent,
                        started_at=task.started_at,
                        completed_at=task.completed_at
                    ))

        return ArchiveTaskListResponse(tasks=tasks, summary=summary)

    async def cancel_task(self, task_id: str) -> bool:
        """Cancel a running archive task."""
        task = await self.get_task(task_id)
        if not task:
            return False

        if task.status not in [ArchiveTaskStatus.PENDING, ArchiveTaskStatus.IN_PROGRESS,
                               ArchiveTaskStatus.COMPRESSING]:
            return False

        # Cancel the asyncio task if running
        if task_id in self._running_tasks:
            self._running_tasks[task_id].cancel()
            del self._running_tasks[task_id]

        # Update status
        task.status = ArchiveTaskStatus.CANCELLED
        task.completed_at = datetime.now(timezone.utc)
        task.current_step = "Task cancelled by user"
        await self._save_task(task)

        logger.info(f"Cancelled archive task {task_id}")
        return True

    async def _save_task(self, task: ArchiveTask):
        """Save task state to Redis."""
        await self.redis.redis_client.set(
            f"{self.TASK_PREFIX}{task.task_id}",
            task.model_dump_json()
        )
        # Add to sorted set index (score = timestamp)
        await self.redis.redis_client.zadd(
            self.TASK_INDEX,
            {task.task_id: task.started_at.timestamp()}
        )

    async def _execute_archive(self, task: ArchiveTask):
        """Execute the archive task in background."""
        try:
            # Update to in progress
            task.status = ArchiveTaskStatus.IN_PROGRESS
            task.current_step = "Starting data export"
            await self._save_task(task)

            # Get measurements to export
            if task.parameters.include_measurements:
                measurements = task.parameters.include_measurements
            else:
                measurement_response = await self.influxdb.get_measurements()
                measurements = [
                    m.name for m in measurement_response.measurements]

            if not measurements:
                task.status = ArchiveTaskStatus.COMPLETED
                task.progress_percent = 100
                task.current_step = "No data to archive"
                task.completed_at = datetime.now(timezone.utc)
                await self._save_task(task)
                return

            # Create temp directory for export
            temp_dir = self.archive_path / f"temp_{task.task_id}"
            temp_dir.mkdir(parents=True, exist_ok=True)

            try:
                total_records = 0
                # Export each measurement
                for i, measurement in enumerate(measurements):
                    progress = int((i / len(measurements)) * 70)
                    task.progress_percent = progress
                    task.current_step = f"Exporting '{measurement}' ({i + 1} of {len(measurements)})"
                    await self._save_task(task)

                    # Export measurement data
                    records = await self.influxdb.export_data(
                        measurements=[measurement],
                        time_range=task.parameters.time_range
                    )

                    # Write to file
                    output_file = temp_dir / f"{measurement}.json"
                    with open(output_file, 'w') as f:
                        json.dump(records, f)

                    total_records += len(records)

                # Create archive
                task.status = ArchiveTaskStatus.COMPRESSING
                task.progress_percent = 80
                task.current_step = "Compressing archive"
                await self._save_task(task)

                archive_id = f"archive-{secrets.token_hex(8)}"

                if task.parameters.compression == CompressionType.GZIP:
                    archive_filename = f"{task.archive_name}.tar.gz"
                    archive_file = self.archive_path / archive_filename
                    with tarfile.open(archive_file, "w:gz") as tar:
                        tar.add(temp_dir, arcname=task.archive_name)
                else:
                    archive_filename = f"{task.archive_name}.zip"
                    archive_file = self.archive_path / archive_filename
                    with zipfile.ZipFile(archive_file, 'w', zipfile.ZIP_DEFLATED) as zipf:
                        for file_path in temp_dir.rglob('*'):
                            arcname = f"{task.archive_name}/{file_path.relative_to(temp_dir)}"
                            zipf.write(file_path, arcname)

                # Calculate checksum
                task.progress_percent = 95
                task.current_step = "Calculating checksum"
                await self._save_task(task)

                with open(archive_file, 'rb') as f:
                    checksum = hashlib.sha256(f.read()).hexdigest()

                # Get file size
                file_size = archive_file.stat().st_size

                # Create result
                result = ArchiveResult(
                    archive_id=archive_id,
                    file_path=str(archive_file),
                    size_bytes=file_size,
                    size_human=format_bytes(file_size),
                    checksum=f"sha256:{checksum}",
                    record_count=total_records,
                    measurement_count=len(measurements),
                    download_url=f"/data-management/archives/{archive_id}/download",
                    created_at=datetime.now(timezone.utc)
                )

                # Save archive metadata
                archive_metadata = ArchiveMetadata(
                    archive_id=archive_id,
                    name=task.archive_name,
                    file_path=str(archive_file),
                    size_bytes=file_size,
                    size_human=format_bytes(file_size),
                    checksum=f"sha256:{checksum}",
                    record_count=total_records,
                    measurement_count=len(measurements),
                    created_at=datetime.now(timezone.utc),
                    download_url=f"/data-management/archives/{archive_id}/download",
                    compression=task.parameters.compression,
                    time_range=task.parameters.time_range,
                    included_measurements=task.parameters.include_measurements
                )
                await self._save_archive(archive_metadata)

                # Update task as completed
                task.status = ArchiveTaskStatus.COMPLETED
                task.progress_percent = 100
                task.current_step = "Archive complete"
                task.completed_at = datetime.now(timezone.utc)
                task.result = result
                await self._save_task(task)

                logger.info(
                    f"Archive task {task.task_id} completed: {archive_filename}")

            finally:
                # Cleanup temp directory
                if temp_dir.exists():
                    shutil.rmtree(temp_dir)

        except asyncio.CancelledError:
            task.status = ArchiveTaskStatus.CANCELLED
            task.current_step = "Task cancelled"
            task.completed_at = datetime.now(timezone.utc)
            await self._save_task(task)
            logger.info(f"Archive task {task.task_id} was cancelled")

        except Exception as e:
            logger.error(f"Archive task {task.task_id} failed: {e}")
            task.status = ArchiveTaskStatus.FAILED
            task.error_message = str(e)
            task.current_step = f"Failed: {str(e)}"
            task.completed_at = datetime.now(timezone.utc)
            await self._save_task(task)

        finally:
            # Remove from running tasks
            if task.task_id in self._running_tasks:
                del self._running_tasks[task.task_id]

    # =========================================================================
    # Completed Archives Management
    # =========================================================================

    async def _save_archive(self, archive: ArchiveMetadata):
        """Save archive metadata to Redis."""
        await self.redis.redis_client.set(
            f"{self.ARCHIVE_PREFIX}{archive.archive_id}",
            archive.model_dump_json()
        )
        await self.redis.redis_client.zadd(
            self.ARCHIVE_INDEX,
            {archive.archive_id: archive.created_at.timestamp()}
        )

    async def get_archive(self, archive_id: str) -> Optional[ArchiveMetadata]:
        """Get archive metadata by ID."""
        data = await self.redis.redis_client.get(f"{self.ARCHIVE_PREFIX}{archive_id}")
        if data:
            return ArchiveMetadata.model_validate_json(data)
        return None

    async def list_archives(self, limit: int = 50) -> ArchiveListResponse:
        """List all completed archives."""
        archive_ids = await self.redis.redis_client.zrevrange(self.ARCHIVE_INDEX, 0, limit - 1)

        archives = []
        for archive_id_bytes in archive_ids:
            archive_id = archive_id_bytes if isinstance(
                archive_id_bytes, str) else archive_id_bytes.decode()
            archive = await self.get_archive(archive_id)
            if archive:
                archives.append(archive)

        return ArchiveListResponse(
            archives=archives,
            total_count=len(archives)
        )

    async def delete_archive(self, archive_id: str) -> bool:
        """Delete an archive file and metadata."""
        archive = await self.get_archive(archive_id)
        if not archive:
            return False

        # Delete file
        archive_path = Path(archive.file_path)
        if archive_path.exists():
            archive_path.unlink()

        # Delete metadata
        await self.redis.redis_client.delete(f"{self.ARCHIVE_PREFIX}{archive_id}")
        await self.redis.redis_client.zrem(self.ARCHIVE_INDEX, archive_id)

        logger.info(f"Deleted archive {archive_id}")
        return True

    def get_archive_file_path(self, archive_id: str) -> Optional[Path]:
        """Get the file path for an archive."""
        # Synchronous lookup for streaming response
        return None  # Will be looked up via async method in router

    # =========================================================================
    # Database Reset
    # =========================================================================

    async def request_reset_token(self) -> ResetTokenRequest:
        """Generate a reset token for database reset confirmation."""
        # Get current data stats
        status = await self.influxdb.get_status()

        # Generate token
        token = f"confirm-{secrets.token_hex(12)}"
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=5)

        # Store token in Redis with TTL
        await self.redis.redis_client.set(
            f"{self.RESET_TOKEN_PREFIX}{token}",
            json.dumps({
                "created_at": datetime.now(timezone.utc).isoformat(),
                "measurement_count": status.data_summary.measurement_count,
                "record_count": status.data_summary.record_count_estimate
            }),
            ex=300  # 5 minute TTL
        )

        return ResetTokenRequest(
            reset_token=token,
            expires_at=expires_at,
            warning="This will permanently delete ALL sensor data from InfluxDB. This action cannot be undone.",
            affected_measurements=status.data_summary.measurement_count,
            affected_records_estimate=status.data_summary.record_count_estimate
        )

    async def confirm_reset(self, token: str, confirmation_phrase: str) -> ResetResult:
        """Confirm and execute database reset."""
        # Verify token
        token_data = await self.redis.redis_client.get(f"{self.RESET_TOKEN_PREFIX}{token}")
        if not token_data:
            raise ValueError("Invalid or expired reset token")

        # Verify confirmation phrase
        if confirmation_phrase != "DELETE ALL DATA":
            raise ValueError(
                "Invalid confirmation phrase. Must be exactly 'DELETE ALL DATA'")

        # Delete token to prevent reuse
        await self.redis.redis_client.delete(f"{self.RESET_TOKEN_PREFIX}{token}")

        # Execute reset
        try:
            measurement_count, record_count = await self.influxdb.delete_all_data()

            logger.warning(
                f"Database reset executed: deleted {measurement_count} measurements, ~{record_count} records")

            return ResetResult(
                success=True,
                message="Database reset completed successfully",
                deleted_measurements=measurement_count,
                deleted_records_estimate=record_count,
                completed_at=datetime.now(timezone.utc)
            )
        except Exception as e:
            logger.error(f"Database reset failed: {e}")
            raise
