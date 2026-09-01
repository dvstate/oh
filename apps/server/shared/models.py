"""
Shared data models for the Odyssey Health system.
These models define the structure of data exchanged between services.
"""

from datetime import datetime, timezone
from typing import Dict, Any, List, Optional, Union
from pydantic import BaseModel, Field, validator
from enum import Enum
import re


def utc_now() -> datetime:
    """Get current UTC datetime with timezone info"""
    return datetime.now(timezone.utc)


def validate_rsa_public_key(key_str: str) -> str:
    """
    Shared RSA public key validation function.
    Handles both newline-formatted and single-line PEM keys.

    Args:
        key_str: The public key string to validate

    Returns:
        str: The normalized public key string

    Raises:
        ValueError: If the key is invalid
    """
    if not key_str or not key_str.strip():
        raise ValueError('Public key cannot be empty')

    # Normalize the key string
    key_str = key_str.strip()

    # Handle single-line format (like in publishers.json)
    if '\n' not in key_str and '-----BEGIN PUBLIC KEY-----' in key_str:
        # Insert newlines to create proper PEM format
        key_str = key_str.replace(
            '-----BEGIN PUBLIC KEY-----', '-----BEGIN PUBLIC KEY-----\n')
        key_str = key_str.replace(
            '-----END PUBLIC KEY-----', '\n-----END PUBLIC KEY-----')

        # Split the key content into 64-character lines (standard PEM format)
        lines = key_str.split('\n')
        if len(lines) >= 2:
            begin_line = lines[0]
            end_line = lines[-1]
            key_content = ''.join(lines[1:-1])

            # Split key content into 64-character lines
            formatted_lines = [begin_line]
            for i in range(0, len(key_content), 64):
                formatted_lines.append(key_content[i:i+64])
            formatted_lines.append(end_line)

            key_str = '\n'.join(formatted_lines)

    # Basic PEM format validation
    if not (key_str.startswith('-----BEGIN') and key_str.endswith('-----')):
        raise ValueError('Public key must be in PEM format')

    # Validate the actual RSA key structure using cryptography library
    try:
        from cryptography.hazmat.primitives import serialization
        from cryptography.hazmat.primitives.asymmetric import rsa

        # Parse the key to ensure it's a valid RSA public key
        public_key = serialization.load_pem_public_key(key_str.encode('utf-8'))

        # Ensure it's an RSA key
        if not isinstance(public_key, rsa.RSAPublicKey):
            raise ValueError('Key must be an RSA public key')

    except Exception as e:
        raise ValueError(f'Invalid RSA public key: {str(e)}')

    return key_str


# Type alias for scalar field values (supported by InfluxDB natively)
ScalarFieldValue = Union[int, float, str, bool]

# Type alias for array field values (will be JSON-serialized for InfluxDB)
ArrayFieldValue = List[ScalarFieldValue]

# Type alias for all supported field values
FieldValue = Union[ScalarFieldValue, ArrayFieldValue]

# Keep server-side validation aligned with odyssey-health-manager/shared.
ID_PATTERN = r'^[a-z0-9_.-]+$'
FIELD_ID_PATTERN = r'^[a-zA-Z0-9_/-]+$'


class SensorData(BaseModel):
    """
    Sensor data model matching the specified JSON format.

    Example:
    {
        "SensorId": "engine_rpm",
        "Time": "1981-05-13T15:30:27.123456Z",
        "Tags": {
            "uxv_id": "black",
            "engine_id": "port"
        },
        "Fields": {
            "rpm": 3450,
            "vibration_samples": [0.1, 0.2, 0.15, 0.18]
        }   
    }

    Note: Array fields are supported but will be JSON-serialized when stored in InfluxDB.
    Array fields are NOT compatible with health checks or alert rules - they are for
    logging/post-analysis only. In InfluxDB, array fields will have "_json" appended
    to their field names.
    """
    SensorId: str = Field(..., description="Unique identifier for the sensor")
    Time: datetime = Field(...,
                           description="ISO8601 timestamp when data was collected")
    Tags: Dict[str, str] = Field(
        default_factory=dict, description="Key-value pairs for sensor metadata")
    Fields: Dict[str, FieldValue] = Field(
        ..., description="Actual sensor measurements. Supports int, float, str, bool, and arrays of these types. Arrays are JSON-serialized for storage.")


# =============================================================================
# Health Check Schema Models
# =============================================================================

class HealthCheckStatus(str, Enum):
    """
    Standardized health check status enum.
    All health checks report one of these status values.
    """
    HEALTHY = "HEALTHY"      # All criteria pass, operating normally
    DEGRADED = "DEGRADED"    # Functional but suboptimal performance
    WARNING = "WARNING"      # Approaching critical thresholds
    CRITICAL = "CRITICAL"    # Failure or immediate action required
    UNKNOWN = "UNKNOWN"      # Cannot determine status (no data, stale, etc.)


class RuleStatus(str, Enum):
    """
    Status values that can be used in health check rules.
    UNKNOWN is not valid in rules - it's a derived status only.
    """
    HEALTHY = "HEALTHY"
    DEGRADED = "DEGRADED"
    WARNING = "WARNING"
    CRITICAL = "CRITICAL"


class ConditionOperator(str, Enum):
    """
    Condition operators for health check rules.

    Used for pure value comparisons (comparing a sensor field value against
    an expected value). All operators work on the field value directly.
    """
    EQUAL_TO = "EqualTo"
    NOT_EQUAL_TO = "NotEqualTo"
    LESS_THAN = "LessThan"
    GREATER_THAN = "GreaterThan"
    LESS_THAN_OR_EQUAL = "LessThanOrEqual"
    GREATER_THAN_OR_EQUAL = "GreaterThanOrEqual"


class ConditionLogic(str, Enum):
    """Logic for combining multiple conditions in a rule."""
    AND = "AND"  # All conditions must match
    OR = "OR"    # Any condition can match


class RuleEvaluation(str, Enum):
    """How to evaluate multiple rules in a health check."""
    WORST = "WORST"          # Return highest severity from all matching rules
    FIRST_MATCH = "FIRST_MATCH"  # Return status of first matching rule


class MeasurementType(str, Enum):
    """Derived condition measurement types based on recent sensor history."""
    ROLLING_AVERAGE = "ROLLING_AVERAGE"
    RATE_OF_CHANGE = "RATE_OF_CHANGE"
    MIN = "MIN"
    MAX = "MAX"
    DELTA = "DELTA"
    COUNT = "COUNT"


class RateUnit(str, Enum):
    """Units for normalizing rate-of-change measurements."""
    PER_SECOND = "PER_SECOND"
    PER_MINUTE = "PER_MINUTE"
    PER_HOUR = "PER_HOUR"


class FieldType(str, Enum):
    """Publisher sensor field types accepted in mission configuration."""
    STRING = "STRING"
    INT = "INT"
    FLOAT = "FLOAT"
    BOOL = "BOOL"


# Priority mapping for determining worst status
HEALTH_STATUS_PRIORITY = {
    "UNKNOWN": 0,    # Lowest (indeterminate)
    "HEALTHY": 1,
    "DEGRADED": 2,
    "WARNING": 3,
    "CRITICAL": 4,   # Highest severity
}


class ConditionMeasurement(BaseModel):
    """
    Optional condition measurement configuration.
    Omitted measurement means the condition uses the latest reported value.
    """
    type: MeasurementType = Field(..., description="Measurement type")
    windowSeconds: int = Field(
        ...,
        ge=1,
        description="Window size in seconds for measurement calculation")
    rateUnit: Optional[RateUnit] = Field(
        default=None,
        description="Rate-of-change unit; defaults to PER_SECOND when omitted")


class Condition(BaseModel):
    """
    A single condition that evaluates a sensor field against a value.
    Used in HealthRule to define when a rule matches.
    """
    sensorId: str = Field(..., min_length=1,
                          description="Sensor ID in InfluxDB")
    fieldId: str = Field(
        ...,
        min_length=1,
        max_length=200,
        pattern=FIELD_ID_PATTERN,
        description="Field ID within the sensor")
    tagValues: Optional[Dict[str, str]] = Field(
        default=None, description="Optional tag filters")
    measurement: Optional[ConditionMeasurement] = Field(
        default=None,
        description="Optional measurement derived from recent sensor history")
    operator: ConditionOperator = Field(...,
                                        description="Comparison operator")
    value: Union[str, int, float, bool] = Field(...,
                                                description="Value to compare against")


class HealthRule(BaseModel):
    """
    A rule that maps conditions to a health status.
    When all/any conditions match (based on conditionLogic), the rule's status is applied.
    """
    conditions: List[Condition] = Field(
        ..., min_length=1, description="One or more conditions to evaluate")
    conditionLogic: ConditionLogic = Field(
        default=ConditionLogic.AND,
        description="AND = all must match, OR = any can match")
    status: RuleStatus = Field(...,
                               description="Status to return when rule matches")


class HealthCheck(BaseModel):
    """
    Complete health check definition.

    Example:
    {
        "id": "cpu_percent",
        "prettyName": "CPU Usage",
        "prettyDesc": "CPU usage monitoring with multi-tier thresholds",
        "defaultStatus": "UNKNOWN",
        "ruleEvaluation": "WORST",
        "rules": [
            {
                "conditions": [
                    {"sensorId": "cpu_stats", "fieldId": "cpu_percent", "operator": "GreaterThanOrEqual", "value": 95}
                ],
                "conditionLogic": "AND",
                "status": "CRITICAL"
            },
            {
                "conditions": [
                    {"sensorId": "cpu_stats", "fieldId": "cpu_percent", "operator": "LessThan", "value": 80}
                ],
                "conditionLogic": "AND",
                "status": "HEALTHY"
            }
        ]
    }
    """
    id: str = Field(..., min_length=1, max_length=100, pattern=ID_PATTERN,
                    description="Unique identifier for the health check")
    prettyName: str = Field(..., min_length=1, max_length=200,
                            description="Human-readable name")
    prettyDesc: str = Field(..., min_length=1, max_length=1000,
                            description="Human-readable description")
    defaultStatus: HealthCheckStatus = Field(
        default=HealthCheckStatus.UNKNOWN,
        description="Status to return when no rules match")
    rules: List[HealthRule] = Field(
        ..., min_length=1, description="At least one rule required")
    ruleEvaluation: RuleEvaluation = Field(
        default=RuleEvaluation.WORST,
        description="How to evaluate multiple matching rules")
    hash: Optional[str] = Field(
        None, description="Content hash for change detection")
    lastModified: Optional[str] = Field(
        None, description="ISO 8601 datetime of last modification")
    created_at: Optional[str] = Field(
        None, description="ISO 8601 datetime when the health check was created")
    updated_at: Optional[str] = Field(
        None, description="ISO 8601 datetime when the health check was updated")

    # Configuration for staleness detection
    stalenessThresholdSeconds: int = Field(
        default=30,
        description="Threshold in seconds for marking data as stale (results in UNKNOWN)")


# API Response Models

class ConditionResult(BaseModel):
    """
    Result of evaluating a single condition.
    Includes the actual sensor value for frontend drill-down capability.
    """
    sensorId: str = Field(..., description="Sensor ID that was evaluated")
    fieldId: str = Field(..., description="Field ID that was evaluated")
    tagValues: Optional[Dict[str, str]] = Field(
        None, description="Tag filters used")
    actualValue: Optional[Union[str, int, float, bool]] = Field(
        None, description="Actual sensor value (null if missing)")
    valueTimestamp: Optional[str] = Field(
        None, description="ISO 8601 timestamp of the sensor value")
    measurementType: Optional[str] = Field(
        None, description="Measurement type used to compute actualValue")
    measurementWindowSeconds: Optional[int] = Field(
        None, description="Measurement window size in seconds")
    measurementRateUnit: Optional[str] = Field(
        None, description="Rate unit used for rate-of-change measurements")
    sampleCount: Optional[int] = Field(
        None, description="Number of samples used to compute actualValue")
    windowStart: Optional[str] = Field(
        None, description="Inclusive ISO 8601 start of the measurement window")
    windowEnd: Optional[str] = Field(
        None, description="ISO 8601 end of the measurement window")
    operator: str = Field(..., description="Operator that was applied")
    expectedValue: Union[str, int, float, bool] = Field(...,
                                                        description="Value that was compared against")
    passed: bool = Field(..., description="Whether the condition was met")


class RuleResult(BaseModel):
    """
    Result of evaluating a single rule.
    Includes all condition results for transparency.
    """
    conditionResults: List[ConditionResult] = Field(
        default_factory=list, description="Results of each condition evaluation")
    conditionLogic: str = Field(..., description="Logic used (AND/OR)")
    ruleMatched: bool = Field(..., description="Whether the rule matched")
    resultStatus: str = Field(...,
                              description="The status this rule would return if matched")


class HealthCheckResult(BaseModel):
    """
    Complete result of a health check evaluation.
    Includes detailed rule results for frontend drill-down capability.
    """
    healthCheckId: str = Field(..., description="ID of the health check")
    prettyName: str = Field(..., description="Human-readable name")
    prettyDesc: str = Field(..., description="Human-readable description")
    status: HealthCheckStatus = Field(..., description="Final computed status")
    scoredAt: str = Field(...,
                          description="ISO 8601 timestamp when scoring was performed")
    sensorDataTimestamp: Optional[str] = Field(
        None, description="ISO 8601 timestamp of the sensor data used")
    ruleEvaluation: str = Field(...,
                                description="Evaluation method used (WORST/FIRST_MATCH)")
    ruleResults: List[RuleResult] = Field(
        default_factory=list, description="Detailed results of each rule evaluation")

    # Mission scoping fields
    managerId: Optional[str] = Field(None, description="Manager ID")
    userId: Optional[str] = Field(None, description="User ID")
    missionId: Optional[str] = Field(None, description="Mission ID")


class MissionHealthChecksResponse(BaseModel):
    """
    Response structure for health check API endpoint.
    Compatible with TypeScript Manager schema.
    """
    managerId: str = Field(..., description="Manager ID")
    userId: str = Field(..., description="User ID")
    missionId: str = Field(..., description="Mission ID")
    healthChecks: List[HealthCheckResult] = Field(
        default_factory=list, description="Health check results for this mission")
    timestamp: str = Field(...,
                           description="ISO 8601 timestamp of this response")


# WebSocket Message for Health Checks (summary only for bandwidth efficiency)

class HealthCheckUpdateMessage(BaseModel):
    """
    WebSocket message for health check status updates.
    Contains summary data only - full details available via REST API.
    """
    type: str = Field(default="HEALTH_CHECK_UPDATE",
                      description="Message type")
    healthCheckId: str = Field(..., description="Health check ID")
    status: HealthCheckStatus = Field(..., description="Current status")
    scoredAt: str = Field(..., description="ISO 8601 timestamp")
    managerId: str = Field(..., description="Manager ID")
    userId: str = Field(..., description="User ID")
    missionId: str = Field(..., description="Mission ID")


# =============================================================================
# System Info and WebSocket Models
# =============================================================================

class SystemInfo(BaseModel):
    """System information for client discovery"""
    health_check_stream_endpoint: str = Field(
        ..., description="WebSocket endpoint for health check stream")
    sensor_stream_endpoint: str = Field(
        ..., description="WebSocket endpoint for sensor data stream")
    server_version: str = Field(default="1.0.0", description="Server version")
    supported_api_version: str = Field(
        default="v1", description="Supported API version")


class WebSocketMessage(BaseModel):
    """Base WebSocket message structure"""
    type: str = Field(..., description="Message type")
    timestamp: datetime = Field(
        default_factory=utc_now, description="Message timestamp")
    data: Optional[Dict[str, Any]] = Field(None, description="Message payload")


class PingMessage(WebSocketMessage):
    """PING message for latency monitoring"""
    type: str = Field(default="PING", description="Message type")


class PongMessage(WebSocketMessage):
    """PONG response message"""
    type: str = Field(default="PONG", description="Message type")
    ping_timestamp: datetime = Field(...,
                                     description="Original PING timestamp")


class SensorDataMessage(WebSocketMessage):
    """Sensor data WebSocket message"""
    type: str = Field(default="SENSOR_DATA", description="Message type")
    data: SensorData = Field(..., description="Sensor data payload")


class HealthCheckMessage(WebSocketMessage):
    """Health check result WebSocket message"""
    type: str = Field(default="HEALTH_CHECK", description="Message type")
    health_check_result: HealthCheckResult = Field(
        ..., description="Health check result payload")


class PerformanceMetrics(BaseModel):
    """Performance metrics for self-health monitoring"""
    request_processing_time_ms: float = Field(
        ..., description="Request processing time in milliseconds")
    network_latency_ms: float = Field(...,
                                      description="Network latency in milliseconds")
    websocket_latency_ms: Optional[float] = Field(
        None, description="WebSocket round-trip latency")
    timestamp: datetime = Field(
        default_factory=utc_now, description="Metric timestamp")


# =============================================================================
# Publisher Models
# =============================================================================

class SensorField(BaseModel):
    """Sensor field definition"""
    id: str = Field(..., description="Field identifier")
    type: FieldType = Field(..., description="Field data type")
    description: Optional[str] = Field(None, description="Field description")

    @validator('id')
    def validate_field_id(cls, v):
        """Validate field ID format to match manager field IDs."""
        if not re.match(FIELD_ID_PATTERN, v):
            raise ValueError(
                'Field ID can only contain letters, numbers, underscores, hyphens, and slashes')
        return v


class SensorTag(BaseModel):
    """Sensor tag definition"""
    id: str = Field(..., description="Tag identifier")
    description: Optional[str] = Field(None, description="Tag description")
    values: List[str] = Field(..., description="Allowed tag values")


class Sensor(BaseModel):
    """Sensor definition"""
    id: str = Field(..., description="Sensor identifier")
    description: Optional[str] = Field(None, description="Sensor description")
    fields: List[SensorField] = Field(
        default_factory=list, description="Sensor fields")
    tags: List[SensorTag] = Field(
        default_factory=list, description="Sensor tags")


class PublisherConfig(BaseModel):
    """Publisher configuration model"""
    id: str = Field(..., description="Unique publisher identifier")
    name: str = Field(..., description="Human-readable publisher name")
    publicKey: Optional[str] = Field(
        default="",
        description="RSA public key for JWT verification (PEM format). Optional when allowUnauthenticatedPublishers is enabled on the server.")
    sensors: List[Sensor] = Field(
        default_factory=list, description="Sensor definitions")

    @property
    def sensorIds(self) -> List[str]:
        """Get list of sensor IDs allowed for this publisher."""
        return [sensor.id for sensor in self.sensors]

    @validator('id')
    def validate_publisher_id(cls, v):
        """Validate publisher ID format - allows letters, numbers, underscores, hyphens, and dots"""
        if not re.match(r'^[a-z0-9_.-]+$', v.lower()):
            raise ValueError(
                'Publisher ID can only contain lowercase letters, numbers, underscores, hyphens, and dots')
        return v.lower()

    @validator('publicKey', pre=True, always=True)
    def validate_public_key(cls, v):
        """Validate RSA public key format - allows empty/missing when auth is disabled"""
        if not v or not str(v).strip():
            return ""  # Allow empty/missing publicKey
        return validate_rsa_public_key(v)


class PublisherJWTPayload(BaseModel):
    """Expected JWT payload structure for publisher authentication"""
    publisher_id: str = Field(...,
                              description="Publisher ID from configuration")
    sensor_id: str = Field(..., description="Sensor ID being published")
    iat: Optional[int] = Field(None, description="Issued at timestamp")
    exp: Optional[int] = Field(None, description="Expiration timestamp")


# =============================================================================
# Manager Models
# =============================================================================

class ManagerConfig(BaseModel):
    """Manager configuration model"""
    id: str = Field(..., description="Unique manager identifier")
    name: str = Field(..., description="Human-readable manager name")
    description: str = Field(..., description="Manager description")
    publicKey: str = Field(...,
                           description="RSA public key for JWT verification (PEM format)")

    @validator('id')
    def validate_manager_id(cls, v):
        """Validate manager ID format - allows letters, numbers, underscores, hyphens, and dots"""
        if not re.match(r'^[a-z0-9_.-]+$', v.lower()):
            raise ValueError(
                'Manager ID can only contain lowercase letters, numbers, underscores, hyphens, and dots')
        return v.lower()

    @validator('publicKey')
    def validate_public_key(cls, v):
        """Validate RSA public key format using shared validation function"""
        return validate_rsa_public_key(v)


class ManagerJWTPayload(BaseModel):
    """Expected JWT payload structure for manager authentication"""
    iss: str = Field(..., description="Manager ID (issuer claim)")
    sub: str = Field(..., description="User ID (subject claim)")
    user_group: str = Field(..., description="User group")
    exp: int = Field(..., description="Expiration timestamp")
    iat: int = Field(..., description="Issued at timestamp")


# =============================================================================
# Active Mission Models
# =============================================================================

class ActiveMission(BaseModel):
    """Active mission data structure"""
    missionId: str = Field(..., description="Mission identifier")
    activatedAt: str = Field(...,
                             description="ISO 8601 datetime string when mission was activated")

    @validator('missionId')
    def validate_mission_id(cls, v):
        """Validate mission ID format - allows letters, numbers, underscores, hyphens, and dots"""
        if not v.strip():
            raise ValueError('Mission ID cannot be empty')
        if len(v) > 100:
            raise ValueError('Mission ID cannot exceed 100 characters')
        if not re.match(r'^[a-zA-Z0-9_.-]+$', v):
            raise ValueError(
                'Mission ID can only contain letters, numbers, underscores, hyphens, and dots')
        return v

    @validator('activatedAt')
    def validate_activated_at(cls, v):
        """Validate ISO 8601 datetime format"""
        try:
            datetime.fromisoformat(v.replace('Z', '+00:00'))
        except ValueError:
            raise ValueError('Activated at must be a valid ISO 8601 datetime')
        return v


class ServerMission(BaseModel):
    """
    Mission metadata for validation.
    Contains health check definitions that the health check worker will process.
    """
    id: str = Field(..., description="Mission identifier")
    name: str = Field(..., description="Mission display name")
    description: Optional[str] = Field(None, description="Mission description")
    updated_at: Optional[str] = Field(
        None, description="Last update timestamp")
    healthChecks: List[HealthCheck] = Field(
        default_factory=list,
        description="Health checks for this mission")
    publishers: List[PublisherConfig] = Field(
        default_factory=list, description="Publishers for this mission")
    alerts: List["AlertRule"] = Field(
        default_factory=list, description="Alert rules for this mission")


class SetActiveMissionRequest(BaseModel):
    """Request body for setting active mission"""
    serverMission: ServerMission = Field(...,
                                         description="Server mission data to activate")


class ActiveMissionResponse(BaseModel):
    """Response structure for active mission API endpoints"""
    success: bool = Field(...,
                          description="Whether the operation was successful")
    activeMission: Optional[ActiveMission] = Field(
        None, description="Active mission data or null")
    activatedAt: Optional[str] = Field(
        None, description="ISO 8601 datetime when mission was activated")
    deactivatedAt: Optional[str] = Field(
        None, description="ISO 8601 datetime when mission was deactivated")
    message: Optional[str] = Field(None, description="Human-readable message")


# =============================================================================
# System Status Models
# =============================================================================

class SystemHealthStatus(BaseModel):
    """System health status information (for service health checks)"""
    status: str = Field(...,
                        description="Health status: 'healthy' or 'unhealthy'")
    messages: List[str] = Field(
        default_factory=list, description="Optional health messages")
    lastChecked: str = Field(...,
                             description="ISO 8601 UTC datetime when health was last checked")

    @validator('status')
    def validate_status(cls, v):
        """Validate status is either 'healthy' or 'unhealthy'"""
        if v not in ['healthy', 'unhealthy']:
            raise ValueError("Status must be 'healthy' or 'unhealthy'")
        return v


class MissionInfo(BaseModel):
    """Active mission information for system status"""
    user: str = Field(..., description="User ID that activated the mission")
    manager: str = Field(...,
                         description="Manager ID that activated the mission")
    mission: str = Field(..., description="Mission ID")


class SystemStatusResponse(BaseModel):
    """System status response structure"""
    id: str = Field(..., description="Server ID")
    health: SystemHealthStatus = Field(...,
                                       description="Health status information")
    missions: List[MissionInfo] = Field(
        default_factory=list, description="Active missions")


# =============================================================================
# Publisher WebSocket Message Models
# =============================================================================

class PublisherAuthMessage(BaseModel):
    """Authentication message from publisher via WebSocket"""
    type: str = Field(default="AUTH", description="Message type")
    publisher_id: str = Field(...,
                              description="Publisher ID for authentication")
    sensor_id: str = Field(..., description="Initial sensor ID to verify")
    token: str = Field(...,
                       description="JWT token signed with publisher's private key")


class PublisherAuthResult(BaseModel):
    """Authentication result message sent to publisher via WebSocket"""
    type: str = Field(default="AUTH_RESULT", description="Message type")
    success: bool = Field(..., description="Whether authentication succeeded")
    publisher_id: Optional[str] = Field(
        None, description="Verified publisher ID")
    message: str = Field(..., description="Result message")


class PublisherSensorDataMessage(BaseModel):
    """Sensor data message from publisher via WebSocket"""
    type: str = Field(default="SENSOR_DATA", description="Message type")
    data: SensorData = Field(..., description="The sensor data payload")


class PublisherAckMessage(BaseModel):
    """Acknowledgment message sent back to publisher via WebSocket"""
    type: str = Field(default="ACK", description="Message type")
    status: str = Field(...,
                        description="Result status: 'accepted' or 'error'")
    processing_time_ms: Optional[float] = Field(
        None, description="Server processing time in milliseconds")
    network_latency_ms: Optional[float] = Field(
        None, description="Network latency in milliseconds")
    error: Optional[str] = Field(
        None, description="Error message if status is 'error'")


# =============================================================================
# Alert System Models
# =============================================================================

class AlertSeverity(str, Enum):
    """Alert severity levels"""
    INFO = "Info"
    WARNING = "Warning"
    CRITICAL = "Critical"
    EMERGENCY = "Emergency"


class AlertRuleOperator(str, Enum):
    """Rule operators for alert trigger criteria"""
    LESS_THAN = "LessThan"
    GREATER_THAN = "GreaterThan"
    EQUAL_TO = "EqualTo"
    NOT_EQUAL_TO = "NotEqualTo"
    AGE_OLDER_THAN = "AgeOlderThan"


class AlertTriggerCriteria(BaseModel):
    """
    Defines criteria for triggering an alert.
    """
    sensorId: str = Field(..., description="Sensor ID to match against")
    fieldId: str = Field(...,
                         description="Field within sensor data to evaluate")
    tagValues: Dict[str, str] = Field(
        default_factory=dict, description="Tag values that must match")
    rule: AlertRuleOperator = Field(
        ..., description="Rule operator to apply (LessThan, GreaterThan, EqualTo, NotEqualTo, AgeOlderThan)")
    threshold: str = Field(...,
                           description="Threshold value to compare against")


class AlertRule(BaseModel):
    """
    Alert rule configuration for mission-scoped alerts.

    Example:
    {
        "id": "engine_temp_critical",
        "name": "Engine Temperature Critical",
        "description": "Engine temperature exceeds safe limit",
        "severity": "Critical",
        "system": "Engine Cooling System",
        "message": "Engine temperature is {value}°C (threshold: {threshold}°C)",
        "triggerCriteria": [...],
        "logicalOperator": "OR",
        "activationDelaySeconds": 5,
        "deactivationDelaySeconds": 30,
        "cooldownSeconds": 120
    }
    """
    id: str = Field(..., description="Unique identifier for the alert rule")
    name: str = Field(..., description="Human-readable alert name")
    description: str = Field(...,
                             description="Detailed description of the alert")
    severity: AlertSeverity = Field(..., description="Alert severity level")
    system: str = Field(...,
                        description="System name for grouping (e.g., 'Engine Cooling System')")
    message: str = Field(
        ..., description="Alert message template with {value}, {threshold} placeholders")
    triggerCriteria: List[AlertTriggerCriteria] = Field(
        ..., description="List of trigger criteria")
    logicalOperator: str = Field(
        default="OR", description="Logical operator: 'AND' or 'OR'")
    activationDelaySeconds: int = Field(
        default=0, description="Seconds condition must persist before activation")
    deactivationDelaySeconds: int = Field(
        default=30, description="Seconds condition must clear before deactivation")
    cooldownSeconds: int = Field(
        default=60, description="Minimum seconds between re-activations")

    @validator('id')
    def validate_alert_id(cls, v):
        """Validate alert ID format - allows letters, numbers, underscores, hyphens, and dots"""
        if not re.match(r'^[a-zA-Z0-9_.-]+$', v):
            raise ValueError(
                'Alert ID can only contain letters, numbers, underscores, hyphens, and dots')
        return v

    @validator('logicalOperator')
    def validate_logical_operator(cls, v):
        """Validate logical operator"""
        if v.upper() not in ['AND', 'OR']:
            raise ValueError("Logical operator must be 'AND' or 'OR'")
        return v.upper()


class TriggerContributor(BaseModel):
    """
    Represents a sensor value that contributed to an alert trigger.
    Captures the sensor data that caused a criterion to match.
    """
    sensor_id: str = Field(...,
                           description="Sensor ID that contributed to trigger")
    field_id: str = Field(..., description="Field ID that was evaluated")
    value: Union[int, float, str,
                 bool] = Field(..., description="Actual sensor value")
    threshold: str = Field(..., description="Threshold that was exceeded")
    timestamp: datetime = Field(...,
                                description="Timestamp of the sensor data")


class ActiveAlert(BaseModel):
    """
    Represents a currently active alert stored in Redis.
    Contains all information about an alert that has been triggered.
    """
    alert_id: str = Field(..., description="ID of the alert rule")
    name: str = Field(..., description="Human-readable alert name")
    severity: AlertSeverity = Field(..., description="Alert severity level")
    system: str = Field(..., description="System name for grouping")
    message: str = Field(..., description="Interpolated alert message")
    triggered_at: datetime = Field(...,
                                   description="When the alert was activated")
    last_evaluated_at: datetime = Field(...,
                                        description="When the alert was last evaluated")
    trigger_contributors: List[TriggerContributor] = Field(
        default_factory=list, description="Sensor values that triggered the alert")
    logical_operator: str = Field(
        default="OR", description="Logical operator used")
    manager_id: str = Field(..., description="Manager ID from mission context")
    user_id: str = Field(..., description="User ID from mission context")
    mission_id: str = Field(...,
                            description="Mission ID containing this alert")


class AlertEventType(str, Enum):
    """Types of alert events for InfluxDB logging"""
    ACTIVATED = "ACTIVATED"
    DEACTIVATED = "DEACTIVATED"
    UPDATED = "UPDATED"


class AlertEvent(BaseModel):
    """
    Alert event for InfluxDB logging.
    Captures state changes and updates to alerts.
    """
    event_type: AlertEventType = Field(..., description="Type of alert event")
    alert: ActiveAlert = Field(..., description="Alert data at time of event")
    timestamp: datetime = Field(
        default_factory=utc_now, description="Event timestamp")
    sensor_data: Optional[SensorData] = Field(
        None, description="Sensor data that caused the event")


class AlertAcknowledgment(BaseModel):
    """
    Acknowledgment information for an alert.
    """
    alert_id: str = Field(..., description="ID of the acknowledged alert")
    acknowledged_at: datetime = Field(...,
                                      description="When the alert was acknowledged")
    manager_id: str = Field(..., description="Manager ID")
    user_id: str = Field(..., description="User ID who acknowledged")


class ActiveAlertWithAck(BaseModel):
    """
    Active alert with acknowledgment status for API responses.
    """
    alert: ActiveAlert = Field(..., description="The active alert")
    acknowledged: bool = Field(
        default=False, description="Whether the alert has been acknowledged")
    acknowledged_at: Optional[datetime] = Field(
        None, description="When acknowledged, if applicable")


class AlertsResponse(BaseModel):
    """
    Response structure for GET /alerts endpoint.
    """
    alerts: List[ActiveAlertWithAck] = Field(
        default_factory=list, description="List of active alerts with ack status")
    total_count: int = Field(..., description="Total number of active alerts")
    unacknowledged_count: int = Field(...,
                                      description="Number of unacknowledged alerts")


class AcknowledgeAlertResponse(BaseModel):
    """
    Response structure for POST /alerts/{alert_id}/acknowledge endpoint.
    """
    success: bool = Field(...,
                          description="Whether acknowledgment was successful")
    alert_id: str = Field(..., description="ID of the acknowledged alert")
    acknowledged_at: datetime = Field(...,
                                      description="Acknowledgment timestamp")


class AlertHistoryQuery(BaseModel):
    """
    Query parameters for alert history endpoint.
    """
    start_time: Optional[datetime] = Field(
        None, description="Start of time range")
    end_time: Optional[datetime] = Field(None, description="End of time range")
    severity: Optional[AlertSeverity] = Field(
        None, description="Filter by severity")
    system: Optional[str] = Field(None, description="Filter by system name")
    limit: int = Field(default=100, description="Maximum results to return")


class AlertHistoryResponse(BaseModel):
    """
    Response structure for GET /alerts/history endpoint.
    """
    events: List[AlertEvent] = Field(
        default_factory=list, description="Historical alert events")
    total_count: int = Field(..., description="Total matching events")


# Alert State Change Models (for internal use)

class AlertStateChange(BaseModel):
    """
    Represents a state change in an alert.
    Used internally by AlertStateService.
    """
    alert_id: str = Field(..., description="Alert ID")
    previous_state: Optional[str] = Field(
        None, description="Previous state (INACTIVE, PENDING_ACTIVATION, ACTIVE, PENDING_DEACTIVATION)")
    new_state: str = Field(..., description="New state")
    event: Optional[AlertEvent] = Field(
        None, description="Event to publish if state changed")


class AlertTriggerResult(BaseModel):
    """
    Result of evaluating an alert rule against sensor data.
    Used internally by AlertEngine.
    """
    triggered: bool = Field(...,
                            description="Whether the alert criteria were met")
    alert_rule: AlertRule = Field(...,
                                  description="The alert rule that was evaluated")
    contributors: List[TriggerContributor] = Field(
        default_factory=list, description="Sensor values that contributed")
    message: Optional[str] = Field(
        None, description="Interpolated message if triggered")
