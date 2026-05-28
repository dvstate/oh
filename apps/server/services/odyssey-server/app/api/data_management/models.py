"""
Data models for the Data Management API.
Defines request/response models for InfluxDB operations, archiving, and reset.
"""

from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field
from enum import Enum


# =============================================================================
# Enums
# =============================================================================

class CompressionType(str, Enum):
    """Supported compression types for archives."""
    GZIP = "gzip"
    ZIP = "zip"


class ArchiveTaskStatus(str, Enum):
    """Status of an archive task."""
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPRESSING = "compressing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


class ExportFormat(str, Enum):
    """Supported export formats."""
    CSV = "csv"
    JSON = "json"
    LINE_PROTOCOL = "line_protocol"


# =============================================================================
# InfluxDB Status Models
# =============================================================================

class DataSummary(BaseModel):
    """Summary of data stored in InfluxDB."""
    oldest_record_timestamp: Optional[datetime] = None
    newest_record_timestamp: Optional[datetime] = None
    record_count_estimate: int = 0
    storage_size_bytes: int = 0
    storage_size_human: str = "0 B"
    measurement_count: int = 0
    measurements: List[str] = Field(default_factory=list)


class RetentionPolicy(BaseModel):
    """InfluxDB retention policy information."""
    duration: Optional[str] = None
    shard_group_duration: Optional[str] = None


class InfluxDBStatus(BaseModel):
    """Complete InfluxDB status response."""
    connection_status: str = "unknown"
    health: str = "unknown"
    version: Optional[str] = None
    organization: str
    bucket: str
    data_summary: DataSummary = Field(default_factory=DataSummary)
    retention_policy: RetentionPolicy = Field(default_factory=RetentionPolicy)


class MeasurementInfo(BaseModel):
    """Information about a single measurement."""
    name: str
    record_count: int = 0
    oldest_timestamp: Optional[datetime] = None
    newest_timestamp: Optional[datetime] = None
    field_keys: List[str] = Field(default_factory=list)
    tag_keys: List[str] = Field(default_factory=list)


class MeasurementListResponse(BaseModel):
    """Response containing list of measurements."""
    measurements: List[MeasurementInfo] = Field(default_factory=list)
    total_count: int = 0


# =============================================================================
# Archive Request/Response Models
# =============================================================================

class TimeRange(BaseModel):
    """Time range for filtering data."""
    start: Optional[datetime] = None
    stop: Optional[datetime] = None


class ArchiveRequest(BaseModel):
    """Request to create a new archive."""
    archive_name: str = Field(..., min_length=1,
                              max_length=100, description="Name for the archive")
    compression: CompressionType = CompressionType.GZIP
    include_measurements: Optional[List[str]] = Field(
        default=None,
        description="List of measurements to include, null for all"
    )
    time_range: Optional[TimeRange] = Field(
        default=None,
        description="Time range filter for data export"
    )


class ArchiveResult(BaseModel):
    """Result of a completed archive operation."""
    archive_id: str
    file_path: str
    size_bytes: int
    size_human: str
    checksum: str
    record_count: int
    measurement_count: int
    download_url: str
    created_at: datetime


class ArchiveTask(BaseModel):
    """Archive task with status tracking."""
    task_id: str
    archive_name: str
    status: ArchiveTaskStatus
    progress_percent: int = 0
    current_step: str = ""
    started_at: datetime
    completed_at: Optional[datetime] = None
    estimated_completion: Optional[datetime] = None
    error_message: Optional[str] = None
    result: Optional[ArchiveResult] = None
    parameters: ArchiveRequest


class ArchiveTaskSummary(BaseModel):
    """Summary of an archive task for listing."""
    task_id: str
    archive_name: str
    status: ArchiveTaskStatus
    progress_percent: int
    started_at: datetime
    completed_at: Optional[datetime] = None


class ArchiveTaskListResponse(BaseModel):
    """Response containing list of archive tasks."""
    tasks: List[ArchiveTaskSummary] = Field(default_factory=list)
    summary: Dict[str, int] = Field(default_factory=dict)


class ArchiveMetadata(BaseModel):
    """Metadata for a completed archive."""
    archive_id: str
    name: str
    file_path: str
    size_bytes: int
    size_human: str
    checksum: str
    record_count: int
    measurement_count: int
    created_at: datetime
    download_url: str
    compression: CompressionType
    time_range: Optional[TimeRange] = None
    included_measurements: Optional[List[str]] = None


class ArchiveListResponse(BaseModel):
    """Response containing list of completed archives."""
    archives: List[ArchiveMetadata] = Field(default_factory=list)
    total_count: int = 0


# =============================================================================
# Reset Models
# =============================================================================

class ResetTokenRequest(BaseModel):
    """Response with reset token for confirmation."""
    reset_token: str
    expires_at: datetime
    warning: str
    affected_measurements: int
    affected_records_estimate: int


class ResetConfirmRequest(BaseModel):
    """Request to confirm database reset."""
    reset_token: str = Field(...,
                             description="Token received from reset request")
    confirmation_phrase: str = Field(
        ...,
        description="Must be exactly 'DELETE ALL DATA' to confirm"
    )


class ResetResult(BaseModel):
    """Result of a database reset operation."""
    success: bool
    message: str
    deleted_measurements: int
    deleted_records_estimate: int
    completed_at: datetime


# =============================================================================
# Generic API Response Models
# =============================================================================

class DataManagementError(BaseModel):
    """Error details for Data Management API."""
    code: str
    message: str
    details: Optional[str] = None


class DataManagementResponse(BaseModel):
    """Standard response wrapper for Data Management API."""
    success: bool
    data: Optional[Any] = None
    error: Optional[DataManagementError] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)


# =============================================================================
# Error Codes
# =============================================================================

class DataManagementErrorCodes:
    """Error codes for Data Management API."""
    # Connection errors
    INFLUXDB_CONNECTION_ERROR = "INFLUXDB_CONNECTION_ERROR"
    INFLUXDB_QUERY_ERROR = "INFLUXDB_QUERY_ERROR"

    # Archive errors
    ARCHIVE_NOT_FOUND = "ARCHIVE_NOT_FOUND"
    ARCHIVE_TASK_NOT_FOUND = "ARCHIVE_TASK_NOT_FOUND"
    ARCHIVE_CREATION_FAILED = "ARCHIVE_CREATION_FAILED"
    ARCHIVE_ALREADY_EXISTS = "ARCHIVE_ALREADY_EXISTS"
    ARCHIVE_IN_PROGRESS = "ARCHIVE_IN_PROGRESS"

    # Reset errors
    INVALID_RESET_TOKEN = "INVALID_RESET_TOKEN"
    RESET_TOKEN_EXPIRED = "RESET_TOKEN_EXPIRED"
    INVALID_CONFIRMATION_PHRASE = "INVALID_CONFIRMATION_PHRASE"
    RESET_FAILED = "RESET_FAILED"

    # General errors
    VALIDATION_ERROR = "VALIDATION_ERROR"
    INTERNAL_ERROR = "INTERNAL_ERROR"
    OPERATION_CANCELLED = "OPERATION_CANCELLED"
