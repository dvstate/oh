"""
Unit tests for InfluxDBService.
Tests database status, measurements, and data operations with mocked InfluxDB client.
"""

from app.api.data_management.service import InfluxDBService, format_bytes
import pytest
import pytest_asyncio
from datetime import datetime, timezone
from unittest.mock import MagicMock
import sys
import os

# Add project root to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(os.path.dirname(__file__),
                '..', '..', 'services', 'odyssey-server'))


class TestFormatBytes:
    """Tests for the format_bytes helper function."""

    def test_format_bytes_bytes(self):
        """Test formatting bytes."""
        assert format_bytes(0) == "0.00 B"
        assert format_bytes(100) == "100.00 B"
        assert format_bytes(1023) == "1023.00 B"

    def test_format_bytes_kilobytes(self):
        """Test formatting kilobytes."""
        assert format_bytes(1024) == "1.00 KB"
        assert format_bytes(2048) == "2.00 KB"

    def test_format_bytes_megabytes(self):
        """Test formatting megabytes."""
        assert format_bytes(1048576) == "1.00 MB"
        assert format_bytes(1572864) == "1.50 MB"

    def test_format_bytes_gigabytes(self):
        """Test formatting gigabytes."""
        assert format_bytes(1073741824) == "1.00 GB"

    def test_format_bytes_terabytes(self):
        """Test formatting terabytes."""
        assert format_bytes(1099511627776) == "1.00 TB"


class TestInfluxDBServiceStatus:
    """Tests for InfluxDB status operations."""

    @pytest.mark.asyncio
    async def test_get_status_connected(self, influxdb_service, mock_influxdb_client):
        """Test getting status when connected."""
        status = await influxdb_service.get_status()

        assert status is not None
        assert status.connection_status == "connected"
        assert status.health == "pass"
        assert status.version == "2.7.0"
        assert status.organization == "test-org"
        assert status.bucket == "test-bucket"

    @pytest.mark.asyncio
    async def test_get_status_error(self, influxdb_service, mock_influxdb_client):
        """Test getting status when there's an error."""
        # Make health check raise an exception
        mock_influxdb_client.health.side_effect = Exception(
            "Connection failed")

        status = await influxdb_service.get_status()

        assert status.connection_status == "error"
        assert status.health == "fail"

    @pytest.mark.asyncio
    async def test_get_status_disconnected(self, influxdb_service, mock_influxdb_client, mock_influxdb_health):
        """Test getting status when disconnected."""
        mock_influxdb_health.status = "fail"

        status = await influxdb_service.get_status()

        assert status.connection_status == "disconnected"


class TestInfluxDBServiceMeasurements:
    """Tests for measurement operations."""

    @pytest.mark.asyncio
    async def test_get_measurements_empty(self, influxdb_service, mock_influxdb_query_api):
        """Test getting measurements when none exist."""
        mock_influxdb_query_api.query.return_value = []

        result = await influxdb_service.get_measurements()

        assert result is not None
        assert result.total_count == 0
        assert result.measurements == []

    @pytest.mark.asyncio
    async def test_get_measurements_with_data(self, influxdb_service, mock_influxdb_query_api):
        """Test getting measurements with data."""
        # Create mock records
        mock_record1 = MagicMock()
        mock_record1.get_value.return_value = "engine_temp"

        mock_record2 = MagicMock()
        mock_record2.get_value.return_value = "cpu_stats"

        mock_table = MagicMock()
        mock_table.records = [mock_record1, mock_record2]

        # Return measurements for the first query, empty for subsequent detail queries
        call_count = [0]

        def query_side_effect(*args, **kwargs):
            call_count[0] += 1
            if call_count[0] == 1:
                return [mock_table]
            return []

        mock_influxdb_query_api.query.side_effect = query_side_effect

        result = await influxdb_service.get_measurements()

        assert result is not None
        assert result.total_count == 2


class TestInfluxDBServiceDataOperations:
    """Tests for data export and delete operations."""

    @pytest.mark.asyncio
    async def test_export_data_empty(self, influxdb_service, mock_influxdb_query_api):
        """Test exporting data when no data exists."""
        mock_influxdb_query_api.query.return_value = []

        records = await influxdb_service.export_data()

        assert records == []

    @pytest.mark.asyncio
    async def test_export_data_with_records(self, influxdb_service, mock_influxdb_query_api, fixed_time):
        """Test exporting data with records."""
        # Create mock record
        mock_record = MagicMock()
        mock_record.get_time.return_value = fixed_time
        mock_record.get_measurement.return_value = "engine_temp"
        mock_record.get_field.return_value = "temperature"
        mock_record.get_value.return_value = 95.5
        mock_record.values = {
            "_time": fixed_time,
            "_measurement": "engine_temp",
            "_field": "temperature",
            "_value": 95.5,
            "engine_id": "main",
            "result": None,
            "table": 0
        }

        mock_table = MagicMock()
        mock_table.records = [mock_record]

        mock_influxdb_query_api.query.return_value = [mock_table]

        records = await influxdb_service.export_data()

        assert len(records) == 1
        assert records[0]["measurement"] == "engine_temp"
        assert records[0]["field"] == "temperature"
        assert records[0]["value"] == 95.5

    @pytest.mark.asyncio
    async def test_export_data_with_measurement_filter(self, influxdb_service, mock_influxdb_query_api):
        """Test exporting data with measurement filter."""
        mock_influxdb_query_api.query.return_value = []

        await influxdb_service.export_data(measurements=["engine_temp", "cpu_stats"])

        # Verify the query was called
        mock_influxdb_query_api.query.assert_called()

    @pytest.mark.asyncio
    async def test_delete_all_data(self, influxdb_service, mock_influxdb_query_api, mock_influxdb_delete_api):
        """Test deleting all data."""
        # Mock empty query responses
        mock_influxdb_query_api.query.return_value = []

        measurement_count, record_count = await influxdb_service.delete_all_data()

        assert measurement_count == 0
        assert record_count == 0
        mock_influxdb_delete_api.delete.assert_called_once()


class TestInfluxDBServiceClient:
    """Tests for client management."""

    def test_client_lazy_initialization(self):
        """Test that client is lazily initialized."""
        service = InfluxDBService(
            influxdb_url="http://localhost:8086",
            influxdb_token="test-token",
            influxdb_org="test-org",
            influxdb_bucket="test-bucket"
        )

        assert service._client is None
        # Access client property - would normally initialize, but we don't want real connection
        # Just verify the service was created
        assert service.url == "http://localhost:8086"
        assert service.org == "test-org"
        assert service.bucket == "test-bucket"

    def test_close_client(self, influxdb_service, mock_influxdb_client):
        """Test closing the client."""
        influxdb_service.close()

        mock_influxdb_client.close.assert_called_once()
        assert influxdb_service._client is None
