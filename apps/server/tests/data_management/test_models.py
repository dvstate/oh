"""
Unit tests for Data Management API Pydantic models.
Tests model validation, serialization, and enum handling.
"""

from app.api.data_management.models import (
    CompressionType, ArchiveTaskStatus, ExportFormat,
    DataSummary, RetentionPolicy, InfluxDBStatus,
    MeasurementInfo, MeasurementListResponse,
    TimeRange, ArchiveRequest, ArchiveResult, ArchiveTask,
    ArchiveMetadata, ArchiveListResponse,
    ResetTokenRequest, ResetConfirmRequest, ResetResult,
    DataManagementResponse, DataManagementErrorCodes,
)
import pytest
from datetime import datetime, timezone
from pydantic import ValidationError
import sys
import os

# Add project root to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(os.path.dirname(__file__),
                '..', '..', 'services', 'odyssey-server'))


class TestEnums:
    """Tests for enum types."""

    def test_compression_type_values(self):
        """Test CompressionType enum values."""
        assert CompressionType.GZIP.value == "gzip"
        assert CompressionType.ZIP.value == "zip"

    def test_archive_task_status_values(self):
        """Test ArchiveTaskStatus enum values."""
        assert ArchiveTaskStatus.PENDING.value == "pending"
        assert ArchiveTaskStatus.IN_PROGRESS.value == "in_progress"
        assert ArchiveTaskStatus.COMPRESSING.value == "compressing"
        assert ArchiveTaskStatus.COMPLETED.value == "completed"
        assert ArchiveTaskStatus.FAILED.value == "failed"
        assert ArchiveTaskStatus.CANCELLED.value == "cancelled"

    def test_export_format_values(self):
        """Test ExportFormat enum values."""
        assert ExportFormat.CSV.value == "csv"
        assert ExportFormat.JSON.value == "json"
        assert ExportFormat.LINE_PROTOCOL.value == "line_protocol"


class TestDataSummary:
    """Tests for DataSummary model."""

    def test_default_values(self):
        """Test DataSummary default values."""
        summary = DataSummary()

        assert summary.oldest_record_timestamp is None
        assert summary.newest_record_timestamp is None
        assert summary.record_count_estimate == 0
        assert summary.storage_size_bytes == 0
        assert summary.storage_size_human == "0 B"
        assert summary.measurement_count == 0
        assert summary.measurements == []

    def test_with_values(self, fixed_time):
        """Test DataSummary with actual values."""
        summary = DataSummary(
            oldest_record_timestamp=fixed_time,
            newest_record_timestamp=fixed_time,
            record_count_estimate=10000,
            storage_size_bytes=1048576,
            storage_size_human="1.00 MB",
            measurement_count=5,
            measurements=["engine_temp", "cpu_stats", "gps_position",
                          "battery", "altitude"]
        )

        assert summary.record_count_estimate == 10000
        assert summary.measurement_count == 5
        assert len(summary.measurements) == 5


class TestInfluxDBStatus:
    """Tests for InfluxDBStatus model."""

    def test_minimal_status(self):
        """Test InfluxDBStatus with minimal required fields."""
        status = InfluxDBStatus(
            organization="test-org",
            bucket="test-bucket"
        )

        assert status.connection_status == "unknown"
        assert status.health == "unknown"
        assert status.version is None
        assert status.organization == "test-org"
        assert status.bucket == "test-bucket"

    def test_full_status(self, fixed_time):
        """Test InfluxDBStatus with all fields."""
        status = InfluxDBStatus(
            connection_status="connected",
            health="pass",
            version="2.7.0",
            organization="test-org",
            bucket="test-bucket",
            data_summary=DataSummary(
                record_count_estimate=5000,
                measurement_count=3
            ),
            retention_policy=RetentionPolicy(
                duration="30d"
            )
        )

        assert status.connection_status == "connected"
        assert status.health == "pass"
        assert status.version == "2.7.0"
        assert status.data_summary.record_count_estimate == 5000


class TestMeasurementInfo:
    """Tests for MeasurementInfo model."""

    def test_minimal_measurement_info(self):
        """Test MeasurementInfo with minimal fields."""
        info = MeasurementInfo(name="engine_temp")

        assert info.name == "engine_temp"
        assert info.record_count == 0
        assert info.field_keys == []
        assert info.tag_keys == []

    def test_full_measurement_info(self, fixed_time):
        """Test MeasurementInfo with all fields."""
        info = MeasurementInfo(
            name="engine_temp",
            record_count=1000,
            oldest_timestamp=fixed_time,
            newest_timestamp=fixed_time,
            field_keys=["temperature", "pressure"],
            tag_keys=["engine_id", "uxv_id"]
        )

        assert info.name == "engine_temp"
        assert info.record_count == 1000
        assert len(info.field_keys) == 2
        assert "temperature" in info.field_keys


class TestArchiveRequest:
    """Tests for ArchiveRequest model."""

    def test_minimal_archive_request(self):
        """Test ArchiveRequest with minimal fields."""
        request = ArchiveRequest(archive_name="my_archive")

        assert request.archive_name == "my_archive"
        assert request.compression == CompressionType.GZIP
        assert request.include_measurements is None
        assert request.time_range is None

    def test_full_archive_request(self, fixed_time):
        """Test ArchiveRequest with all fields."""
        request = ArchiveRequest(
            archive_name="filtered_archive",
            compression=CompressionType.ZIP,
            include_measurements=["engine_temp", "cpu_stats"],
            time_range=TimeRange(
                start=fixed_time,
                stop=fixed_time
            )
        )

        assert request.archive_name == "filtered_archive"
        assert request.compression == CompressionType.ZIP
        assert len(request.include_measurements) == 2

    def test_archive_name_validation_empty(self):
        """Test that empty archive name is rejected."""
        with pytest.raises(ValidationError):
            ArchiveRequest(archive_name="")

    def test_archive_name_validation_too_long(self):
        """Test that overly long archive name is rejected."""
        with pytest.raises(ValidationError):
            ArchiveRequest(archive_name="a" * 101)


class TestArchiveTask:
    """Tests for ArchiveTask model."""

    def test_archive_task_creation(self, fixed_time):
        """Test ArchiveTask creation."""
        task = ArchiveTask(
            task_id="task-123",
            archive_name="test_archive",
            status=ArchiveTaskStatus.PENDING,
            started_at=fixed_time,
            parameters=ArchiveRequest(archive_name="test_archive")
        )

        assert task.task_id == "task-123"
        assert task.archive_name == "test_archive"
        assert task.status == ArchiveTaskStatus.PENDING
        assert task.progress_percent == 0
        assert task.current_step == ""

    def test_archive_task_completed(self, fixed_time):
        """Test completed ArchiveTask with result."""
        result = ArchiveResult(
            archive_id="archive-123",
            file_path="/archives/test.tar.gz",
            size_bytes=1048576,
            size_human="1.00 MB",
            checksum="sha256:abc123",
            record_count=5000,
            measurement_count=3,
            download_url="/data-management/archives/archive-123/download",
            created_at=fixed_time
        )

        task = ArchiveTask(
            task_id="task-123",
            archive_name="test_archive",
            status=ArchiveTaskStatus.COMPLETED,
            progress_percent=100,
            current_step="Archive complete",
            started_at=fixed_time,
            completed_at=fixed_time,
            parameters=ArchiveRequest(archive_name="test_archive"),
            result=result
        )

        assert task.status == ArchiveTaskStatus.COMPLETED
        assert task.progress_percent == 100
        assert task.result is not None
        assert task.result.archive_id == "archive-123"


class TestResetModels:
    """Tests for database reset models."""

    def test_reset_token_request(self, fixed_time):
        """Test ResetTokenRequest model."""
        request = ResetTokenRequest(
            reset_token="confirm-abc123",
            expires_at=fixed_time,
            warning="This will delete all data",
            affected_measurements=10,
            affected_records_estimate=50000
        )

        assert request.reset_token == "confirm-abc123"
        assert request.affected_measurements == 10
        assert request.affected_records_estimate == 50000

    def test_reset_confirm_request(self):
        """Test ResetConfirmRequest model."""
        request = ResetConfirmRequest(
            reset_token="confirm-abc123",
            confirmation_phrase="DELETE ALL DATA"
        )

        assert request.reset_token == "confirm-abc123"
        assert request.confirmation_phrase == "DELETE ALL DATA"

    def test_reset_result(self, fixed_time):
        """Test ResetResult model."""
        result = ResetResult(
            success=True,
            message="Database reset completed successfully",
            deleted_measurements=10,
            deleted_records_estimate=50000,
            completed_at=fixed_time
        )

        assert result.success is True
        assert result.deleted_measurements == 10


class TestDataManagementResponse:
    """Tests for DataManagementResponse model."""

    def test_success_response(self):
        """Test successful response."""
        response = DataManagementResponse(
            success=True,
            data={"status": "ok"}
        )

        assert response.success is True
        assert response.data == {"status": "ok"}
        assert response.error is None

    def test_error_response(self):
        """Test error response."""
        from app.api.data_management.models import DataManagementError

        error = DataManagementError(
            code=DataManagementErrorCodes.INFLUXDB_CONNECTION_ERROR,
            message="Connection failed",
            details="Timeout"
        )
        response = DataManagementResponse(
            success=False,
            error=error
        )

        assert response.success is False
        assert response.error is not None
        assert response.error.code == "INFLUXDB_CONNECTION_ERROR"


class TestErrorCodes:
    """Tests for DataManagementErrorCodes."""

    def test_error_codes_defined(self):
        """Test that all expected error codes are defined."""
        # Connection errors
        assert DataManagementErrorCodes.INFLUXDB_CONNECTION_ERROR == "INFLUXDB_CONNECTION_ERROR"
        assert DataManagementErrorCodes.INFLUXDB_QUERY_ERROR == "INFLUXDB_QUERY_ERROR"

        # Archive errors
        assert DataManagementErrorCodes.ARCHIVE_NOT_FOUND == "ARCHIVE_NOT_FOUND"
        assert DataManagementErrorCodes.ARCHIVE_TASK_NOT_FOUND == "ARCHIVE_TASK_NOT_FOUND"
        assert DataManagementErrorCodes.ARCHIVE_CREATION_FAILED == "ARCHIVE_CREATION_FAILED"

        # Reset errors
        assert DataManagementErrorCodes.INVALID_RESET_TOKEN == "INVALID_RESET_TOKEN"
        assert DataManagementErrorCodes.RESET_TOKEN_EXPIRED == "RESET_TOKEN_EXPIRED"
        assert DataManagementErrorCodes.INVALID_CONFIRMATION_PHRASE == "INVALID_CONFIRMATION_PHRASE"

        # General errors
        assert DataManagementErrorCodes.INTERNAL_ERROR == "INTERNAL_ERROR"
