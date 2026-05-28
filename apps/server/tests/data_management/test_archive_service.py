"""
Unit tests for ArchiveService.
Tests archive task management, reset token generation, and archive storage.
"""

from app.api.data_management.models import (
    ArchiveRequest, ArchiveTaskStatus, CompressionType,
    ArchiveMetadata, TimeRange
)
import pytest
import pytest_asyncio
from datetime import datetime, timezone, timedelta
from unittest.mock import AsyncMock, MagicMock, patch
import json
import sys
import os

# Add project root to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(os.path.dirname(__file__),
                '..', '..', 'services', 'odyssey-server'))


class TestArchiveTaskManagement:
    """Tests for archive task creation and management."""

    @pytest.mark.asyncio
    async def test_create_archive_task(self, archive_service, sample_archive_request):
        """Test creating a new archive task."""
        task = await archive_service.create_archive_task(sample_archive_request)

        assert task is not None
        assert task.task_id.startswith("archive-")
        assert task.archive_name == "test_archive"
        assert task.status == ArchiveTaskStatus.PENDING
        assert task.progress_percent == 0

    @pytest.mark.asyncio
    async def test_get_task_existing(self, archive_service, sample_archive_request, mock_redis_client):
        """Test retrieving an existing task."""
        # Create a task
        task = await archive_service.create_archive_task(sample_archive_request)

        # Retrieve it
        retrieved = await archive_service.get_task(task.task_id)

        assert retrieved is not None
        assert retrieved.task_id == task.task_id
        assert retrieved.archive_name == task.archive_name

    @pytest.mark.asyncio
    async def test_get_task_not_found(self, archive_service):
        """Test retrieving a non-existent task returns None."""
        result = await archive_service.get_task("nonexistent-task-id")
        assert result is None

    @pytest.mark.asyncio
    async def test_list_tasks_empty(self, archive_service):
        """Test listing tasks when none exist."""
        result = await archive_service.list_tasks()

        assert result.tasks == []
        assert all(count == 0 for count in result.summary.values())

    @pytest.mark.asyncio
    async def test_list_tasks_with_tasks(self, archive_service, sample_archive_request):
        """Test listing tasks with multiple tasks."""
        # Create multiple tasks
        task1 = await archive_service.create_archive_task(
            ArchiveRequest(archive_name="archive_1")
        )
        task2 = await archive_service.create_archive_task(
            ArchiveRequest(archive_name="archive_2")
        )

        result = await archive_service.list_tasks()

        assert len(result.tasks) >= 2
        task_ids = [t.task_id for t in result.tasks]
        assert task1.task_id in task_ids
        assert task2.task_id in task_ids

    @pytest.mark.asyncio
    async def test_cancel_task_pending(self, archive_service, sample_archive_request):
        """Test cancelling a pending task."""
        task = await archive_service.create_archive_task(sample_archive_request)

        # Wait a moment and then cancel
        success = await archive_service.cancel_task(task.task_id)

        assert success is True

        # Verify status changed
        cancelled_task = await archive_service.get_task(task.task_id)
        assert cancelled_task.status == ArchiveTaskStatus.CANCELLED

    @pytest.mark.asyncio
    async def test_cancel_task_not_found(self, archive_service):
        """Test cancelling a non-existent task returns False."""
        success = await archive_service.cancel_task("nonexistent-task-id")
        assert success is False


class TestArchiveStorage:
    """Tests for completed archive storage."""

    @pytest.mark.asyncio
    async def test_get_archive_not_found(self, archive_service):
        """Test getting a non-existent archive returns None."""
        result = await archive_service.get_archive("nonexistent-archive-id")
        assert result is None

    @pytest.mark.asyncio
    async def test_list_archives_empty(self, archive_service):
        """Test listing archives when none exist."""
        result = await archive_service.list_archives()

        assert result.archives == []
        assert result.total_count == 0

    @pytest.mark.asyncio
    async def test_delete_archive_not_found(self, archive_service):
        """Test deleting a non-existent archive returns False."""
        success = await archive_service.delete_archive("nonexistent-archive-id")
        assert success is False


class TestResetTokenManagement:
    """Tests for database reset token generation and validation."""

    @pytest.mark.asyncio
    async def test_request_reset_token(self, archive_service, mock_influxdb_client, mock_redis_client):
        """Test generating a reset token."""
        # Mock the InfluxDB status response
        result = await archive_service.request_reset_token()

        assert result is not None
        assert result.reset_token.startswith("confirm-")
        assert result.warning is not None
        assert result.expires_at > datetime.now(timezone.utc)

    @pytest.mark.asyncio
    async def test_confirm_reset_invalid_token(self, archive_service):
        """Test reset confirmation with invalid token fails."""
        with pytest.raises(ValueError, match="Invalid or expired reset token"):
            await archive_service.confirm_reset(
                token="invalid-token",
                confirmation_phrase="DELETE ALL DATA"
            )

    @pytest.mark.asyncio
    async def test_confirm_reset_wrong_phrase(self, archive_service, mock_redis_client):
        """Test reset confirmation with wrong phrase fails."""
        # First request a token
        reset_request = await archive_service.request_reset_token()

        # Try to confirm with wrong phrase
        with pytest.raises(ValueError, match="Invalid confirmation phrase"):
            await archive_service.confirm_reset(
                token=reset_request.reset_token,
                confirmation_phrase="wrong phrase"
            )

    @pytest.mark.asyncio
    async def test_confirm_reset_success(self, archive_service, mock_redis_client, mock_influxdb_delete_api):
        """Test successful reset confirmation."""
        # First request a token
        reset_request = await archive_service.request_reset_token()

        # Confirm with correct phrase
        result = await archive_service.confirm_reset(
            token=reset_request.reset_token,
            confirmation_phrase="DELETE ALL DATA"
        )

        assert result is not None
        assert result.success is True
        assert result.message == "Database reset completed successfully"

    @pytest.mark.asyncio
    async def test_reset_token_cannot_be_reused(self, archive_service, mock_redis_client):
        """Test that a reset token cannot be used twice."""
        # First request a token
        reset_request = await archive_service.request_reset_token()

        # Use it once
        result = await archive_service.confirm_reset(
            token=reset_request.reset_token,
            confirmation_phrase="DELETE ALL DATA"
        )
        assert result.success is True

        # Try to use it again
        with pytest.raises(ValueError, match="Invalid or expired reset token"):
            await archive_service.confirm_reset(
                token=reset_request.reset_token,
                confirmation_phrase="DELETE ALL DATA"
            )


class TestArchiveServiceHelpers:
    """Tests for helper methods."""

    @pytest.mark.asyncio
    async def test_save_task_persistence(self, archive_service, sample_archive_request, mock_redis_client):
        """Test that task state is persisted to Redis."""
        task = await archive_service.create_archive_task(sample_archive_request)

        # Verify task was saved to Redis
        key = f"archive_task:{task.task_id}"
        assert key in mock_redis_client._storage

    @pytest.mark.asyncio
    async def test_task_index_maintained(self, archive_service, sample_archive_request, mock_redis_client):
        """Test that task index is maintained."""
        task = await archive_service.create_archive_task(sample_archive_request)

        # Verify task was added to index
        assert archive_service.TASK_INDEX in mock_redis_client._sorted_sets
        assert task.task_id in mock_redis_client._sorted_sets[archive_service.TASK_INDEX]
