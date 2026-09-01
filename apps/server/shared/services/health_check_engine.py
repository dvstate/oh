"""
Health Check Engine for evaluating health checks.
Supports multi-tier thresholds, AND/OR condition logic, and WORST/FIRST_MATCH evaluation.
"""

import logging
from collections import deque
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Deque, Dict, List, Optional, Tuple, Union, Any

from ..models import (
    SensorData, HealthCheck, HealthRule, Condition,
    HealthCheckStatus, RuleStatus, ConditionOperator, ConditionLogic,
    RuleEvaluation, MeasurementType, RateUnit, ConditionMeasurement,
    HEALTH_STATUS_PRIORITY,
    HealthCheckResult, RuleResult, ConditionResult
)
from ..utils.logging_utils import setup_logging


logger = setup_logging("health-check-engine")


@dataclass
class MeasurementComputation:
    """Computed value plus metadata for a condition measurement."""
    value: Optional[Any]
    timestamp: Optional[datetime]
    sample_count: int
    window_start: datetime
    window_end: datetime


class SensorDataStore:
    """
    Stores sensor data history for health check evaluation.
    Tracks timestamped values for staleness detection and windowed measurements.
    """

    def __init__(self, retention_seconds: int = 3600):
        # Key: (sensor_id, field_id, frozenset of tag_values) -> timestamped scalar samples
        self._data: Dict[Tuple[str, str, frozenset],
                         Deque[Tuple[datetime, Any]]] = {}
        self.retention_seconds = max(1, int(retention_seconds))

    def set_retention_seconds(self, retention_seconds: int) -> None:
        """Update sample retention and prune history using the current time."""
        self.retention_seconds = max(1, int(retention_seconds))
        self._prune_old_samples(datetime.now(timezone.utc))

    def update(self, sensor_data: SensorData) -> None:
        """Update store with new sensor data."""
        sensor_id = sensor_data.SensorId
        timestamp = self._ensure_aware(sensor_data.Time)

        # Store each field value with its tags
        tags_key = frozenset(sensor_data.Tags.items())

        for field_id, value in sensor_data.Fields.items():
            # Skip array fields - they're not supported for health checks
            if isinstance(value, list):
                logger.debug(
                    f"Skipping array field '{field_id}' for sensor '{sensor_id}'"
                )
                continue

            key = (sensor_id, field_id, tags_key)
            self._data.setdefault(key, deque()).append((timestamp, value))

        self._prune_old_samples(datetime.now(timezone.utc))

    def get_value(
        self,
        sensor_id: str,
        field_id: str,
        tag_values: Optional[Dict[str, str]] = None
    ) -> Tuple[Optional[Any], Optional[datetime]]:
        """
        Get sensor value with timestamp.

        Args:
            sensor_id: Sensor ID to look up
            field_id: Field ID to look up
            tag_values: Optional tag filters (all must match)

        Returns:
            Tuple of (value, timestamp) or (None, None) if not found
        """
        latest_value: Optional[Any] = None
        latest_timestamp: Optional[datetime] = None

        for samples in self._matching_series(sensor_id, field_id, tag_values):
            for timestamp, value in samples:
                if latest_timestamp is None or timestamp >= latest_timestamp:
                    latest_value = value
                    latest_timestamp = timestamp

        return latest_value, latest_timestamp

    def get_window_samples(
        self,
        sensor_id: str,
        field_id: str,
        tag_values: Optional[Dict[str, str]],
        window_seconds: int,
        window_end: Optional[datetime] = None
    ) -> Tuple[List[Tuple[datetime, Any]], datetime, datetime]:
        """Return matching samples inside the requested time window."""
        end = self._ensure_aware(window_end or datetime.now(timezone.utc))
        start = end - timedelta(seconds=window_seconds)
        samples: List[Tuple[datetime, Any]] = []

        for series in self._matching_series(sensor_id, field_id, tag_values):
            samples.extend(
                (timestamp, value)
                for timestamp, value in series
                if start <= timestamp <= end
            )

        samples.sort(key=lambda item: item[0])
        return samples, start, end

    def compute_measurement(
        self,
        sensor_id: str,
        field_id: str,
        tag_values: Optional[Dict[str, str]],
        measurement: ConditionMeasurement,
        window_end: Optional[datetime] = None
    ) -> MeasurementComputation:
        """Compute a windowed measurement for a condition."""
        samples, start, end = self.get_window_samples(
            sensor_id,
            field_id,
            tag_values,
            measurement.windowSeconds,
            window_end
        )
        latest_timestamp = samples[-1][0] if samples else None

        if not samples:
            return MeasurementComputation(
                value=None,
                timestamp=None,
                sample_count=0,
                window_start=start,
                window_end=end
            )

        if measurement.type == MeasurementType.COUNT:
            return MeasurementComputation(
                value=len(samples),
                timestamp=latest_timestamp,
                sample_count=len(samples),
                window_start=start,
                window_end=end
            )

        numeric_samples = self._numeric_samples(samples)
        if numeric_samples is None:
            return MeasurementComputation(
                value=None,
                timestamp=latest_timestamp,
                sample_count=len(samples),
                window_start=start,
                window_end=end
            )

        values = [value for _, value in numeric_samples]
        computed_value: Optional[float]

        if measurement.type == MeasurementType.ROLLING_AVERAGE:
            computed_value = sum(values) / len(values)
        elif measurement.type == MeasurementType.MIN:
            computed_value = min(values)
        elif measurement.type == MeasurementType.MAX:
            computed_value = max(values)
        elif measurement.type in (MeasurementType.DELTA, MeasurementType.RATE_OF_CHANGE):
            if len(numeric_samples) < 2:
                computed_value = None
            else:
                oldest_timestamp, oldest_value = numeric_samples[0]
                newest_timestamp, newest_value = numeric_samples[-1]
                delta = newest_value - oldest_value
                if measurement.type == MeasurementType.DELTA:
                    computed_value = delta
                else:
                    elapsed_seconds = (
                        newest_timestamp - oldest_timestamp).total_seconds()
                    if elapsed_seconds <= 0:
                        computed_value = None
                    else:
                        unit = measurement.rateUnit or RateUnit.PER_SECOND
                        unit_multiplier = {
                            RateUnit.PER_SECOND: 1,
                            RateUnit.PER_MINUTE: 60,
                            RateUnit.PER_HOUR: 3600,
                        }[unit]
                        computed_value = (
                            delta / elapsed_seconds) * unit_multiplier
        else:
            computed_value = None

        return MeasurementComputation(
            value=computed_value,
            timestamp=latest_timestamp,
            sample_count=len(samples),
            window_start=start,
            window_end=end
        )

    def clear(self) -> None:
        """Clear all stored data."""
        self._data.clear()

    def _matching_series(
        self,
        sensor_id: str,
        field_id: str,
        tag_values: Optional[Dict[str, str]] = None
    ) -> List[Deque[Tuple[datetime, Any]]]:
        """Return stored series matching sensor, field, and optional tag filters."""
        tag_items = frozenset(tag_values.items()) if tag_values else None
        matches: List[Deque[Tuple[datetime, Any]]] = []

        for key, samples in self._data.items():
            if key[0] != sensor_id or key[1] != field_id:
                continue
            if tag_items is not None and not tag_items.issubset(key[2]):
                continue
            matches.append(samples)

        return matches

    def _prune_old_samples(self, reference_time: datetime) -> None:
        """Remove samples older than the configured retention window."""
        cutoff = self._ensure_aware(reference_time) - timedelta(
            seconds=self.retention_seconds)
        empty_keys: List[Tuple[str, str, frozenset]] = []

        for key, samples in self._data.items():
            while samples and samples[0][0] < cutoff:
                samples.popleft()
            if not samples:
                empty_keys.append(key)

        for key in empty_keys:
            del self._data[key]

    def _numeric_samples(
        self,
        samples: List[Tuple[datetime, Any]]
    ) -> Optional[List[Tuple[datetime, float]]]:
        """Return numeric samples, or None when the window contains non-numeric values."""
        numeric_samples: List[Tuple[datetime, float]] = []
        for timestamp, value in samples:
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                return None
            numeric_samples.append((timestamp, float(value)))
        return numeric_samples

    def _ensure_aware(self, timestamp: datetime) -> datetime:
        """Normalize timestamps to timezone-aware UTC datetimes."""
        if timestamp.tzinfo is None:
            return timestamp.replace(tzinfo=timezone.utc)
        return timestamp.astimezone(timezone.utc)


class HealthCheckEngine:
    """
    Engine for evaluating health checks.
    Supports multi-tier thresholds, AND/OR logic, and WORST/FIRST_MATCH evaluation.
    """

    def __init__(self, default_staleness_threshold: int = 30):
        """
        Initialize the engine.

        Args:
            default_staleness_threshold: Default threshold in seconds for marking data as stale
        """
        self.logger = setup_logging("health-check-engine")
        self.default_staleness_threshold = default_staleness_threshold

    def evaluate_health_check(
        self,
        health_check: HealthCheck,
        sensor_data_store: SensorDataStore,
        mission_context: Optional[Dict[str, str]] = None
    ) -> HealthCheckResult:
        """
        Evaluate a health check against sensor data.

        Args:
            health_check: The health check definition to evaluate
            sensor_data_store: Store containing sensor data values
            mission_context: Optional dict with manager_id, user_id, mission_id

        Returns:
            HealthCheckResult with status and detailed rule results
        """
        scored_at = datetime.now(
            timezone.utc).isoformat().replace('+00:00', 'Z')
        rule_results: List[RuleResult] = []
        matching_statuses: List[str] = []
        latest_timestamp: Optional[str] = None

        # Evaluate each rule
        for rule in health_check.rules:
            rule_result, is_stale, missing_data, timestamp = self._evaluate_rule(
                rule, sensor_data_store, health_check.stalenessThresholdSeconds
            )
            rule_results.append(rule_result)

            # Track latest timestamp
            if timestamp and (latest_timestamp is None or timestamp > latest_timestamp):
                latest_timestamp = timestamp

            # Check for staleness or missing data -> return UNKNOWN
            if is_stale or missing_data:
                return self._create_result(
                    health_check=health_check,
                    status=HealthCheckStatus.UNKNOWN,
                    scored_at=scored_at,
                    sensor_data_timestamp=latest_timestamp,
                    rule_results=rule_results,
                    mission_context=mission_context
                )

            # Track matching rule statuses
            if rule_result.ruleMatched:
                matching_statuses.append(rule_result.resultStatus)

                # For FIRST_MATCH, return immediately on first match
                if health_check.ruleEvaluation == RuleEvaluation.FIRST_MATCH:
                    return self._create_result(
                        health_check=health_check,
                        status=HealthCheckStatus(rule_result.resultStatus),
                        scored_at=scored_at,
                        sensor_data_timestamp=latest_timestamp,
                        rule_results=rule_results,
                        mission_context=mission_context
                    )

        # Determine final status based on evaluation method
        if matching_statuses:
            if health_check.ruleEvaluation == RuleEvaluation.WORST:
                # Return highest severity status
                final_status = max(
                    matching_statuses,
                    key=lambda s: HEALTH_STATUS_PRIORITY.get(s, 0)
                )
                status = HealthCheckStatus(final_status)
            else:
                # Should not reach here for FIRST_MATCH, but handle gracefully
                status = HealthCheckStatus(matching_statuses[0])
        else:
            # No rules matched - use default status
            status = health_check.defaultStatus

        return self._create_result(
            health_check=health_check,
            status=status,
            scored_at=scored_at,
            sensor_data_timestamp=latest_timestamp,
            rule_results=rule_results,
            mission_context=mission_context
        )

    def _evaluate_rule(
        self,
        rule: HealthRule,
        sensor_data_store: SensorDataStore,
        staleness_threshold: int
    ) -> Tuple[RuleResult, bool, bool, Optional[str]]:
        """
        Evaluate a single rule against sensor data.

        Args:
            rule: The rule to evaluate
            sensor_data_store: Store containing sensor data values
            staleness_threshold: Threshold in seconds for staleness detection

        Returns:
            Tuple of (RuleResult, is_stale, missing_data, latest_timestamp)
        """
        condition_results: List[ConditionResult] = []
        condition_passes: List[bool] = []
        is_stale = False
        missing_data = False
        latest_timestamp: Optional[str] = None

        # Evaluate each condition
        for condition in rule.conditions:
            cond_result, stale, missing, timestamp = self._evaluate_condition(
                condition, sensor_data_store, staleness_threshold
            )
            condition_results.append(cond_result)
            condition_passes.append(cond_result.passed)

            if stale:
                is_stale = True
            if missing:
                missing_data = True
            if timestamp and (latest_timestamp is None or timestamp > latest_timestamp):
                latest_timestamp = timestamp

        # Determine if rule matches based on condition logic
        if rule.conditionLogic == ConditionLogic.AND:
            rule_matched = all(condition_passes)
        else:  # OR
            rule_matched = any(condition_passes)

        rule_result = RuleResult(
            conditionResults=condition_results,
            conditionLogic=rule.conditionLogic.value,
            ruleMatched=rule_matched,
            resultStatus=rule.status.value
        )

        return rule_result, is_stale, missing_data, latest_timestamp

    def _evaluate_condition(
        self,
        condition: Condition,
        sensor_data_store: SensorDataStore,
        staleness_threshold: int
    ) -> Tuple[ConditionResult, bool, bool, Optional[str]]:
        """
        Evaluate a single condition against sensor data.

        Args:
            condition: The condition to evaluate
            sensor_data_store: Store containing sensor data values
            staleness_threshold: Threshold in seconds for staleness detection

        Returns:
            Tuple of (ConditionResult, is_stale, missing_data, value_timestamp)
        """
        measurement_result: Optional[MeasurementComputation] = None
        if condition.measurement:
            measurement_result = sensor_data_store.compute_measurement(
                condition.sensorId,
                condition.fieldId,
                condition.tagValues,
                condition.measurement
            )
            value = measurement_result.value
            timestamp = measurement_result.timestamp
        else:
            value, timestamp = sensor_data_store.get_value(
                condition.sensorId,
                condition.fieldId,
                condition.tagValues
            )

        timestamp_str = self._format_timestamp(timestamp)
        measurement_fields = self._measurement_result_fields(
            condition.measurement,
            measurement_result
        )

        # Check for staleness
        is_stale = False
        if timestamp:
            now = datetime.now(timezone.utc)
            # Ensure timestamp is timezone-aware
            if timestamp.tzinfo is None:
                timestamp = timestamp.replace(tzinfo=timezone.utc)
            age_seconds = (now - timestamp).total_seconds()
            if age_seconds > staleness_threshold:
                self.logger.debug(
                    f"Stale data for condition: sensor={condition.sensorId}, "
                    f"field={condition.fieldId}, age={age_seconds}s > threshold={staleness_threshold}s"
                )
                is_stale = True

        # Handle missing data
        if value is None:
            self.logger.debug(
                f"Missing data for condition: sensor={condition.sensorId}, "
                f"field={condition.fieldId}, tags={condition.tagValues}, "
                f"measurement={condition.measurement}"
            )
            return ConditionResult(
                sensorId=condition.sensorId,
                fieldId=condition.fieldId,
                tagValues=condition.tagValues,
                actualValue=None,
                valueTimestamp=timestamp_str,
                operator=condition.operator.value,
                expectedValue=condition.value,
                passed=False,
                **measurement_fields
            ), is_stale, True, timestamp_str

        # Apply operator
        passed = self._apply_operator(
            condition.operator, value, condition.value)

        return ConditionResult(
            sensorId=condition.sensorId,
            fieldId=condition.fieldId,
            tagValues=condition.tagValues,
            actualValue=value,
            valueTimestamp=timestamp_str,
            operator=condition.operator.value,
            expectedValue=condition.value,
            passed=passed,
            **measurement_fields
        ), is_stale, False, timestamp_str

    def _apply_operator(
        self,
        operator: ConditionOperator,
        actual_value: Any,
        expected_value: Union[str, int, float, bool]
    ) -> bool:
        """
        Apply a comparison operator.

        Args:
            operator: The operator to apply
            actual_value: The actual sensor value
            expected_value: The expected value from the condition

        Returns:
            True if condition passes, False otherwise
        """
        try:
            if operator == ConditionOperator.EQUAL_TO:
                # Handle type coercion for equality
                if isinstance(actual_value, (int, float)) and isinstance(expected_value, (int, float, str)):
                    try:
                        return float(actual_value) == float(expected_value)
                    except (ValueError, TypeError):
                        pass
                return str(actual_value) == str(expected_value)

            elif operator == ConditionOperator.NOT_EQUAL_TO:
                # Handle type coercion for inequality
                if isinstance(actual_value, (int, float)) and isinstance(expected_value, (int, float, str)):
                    try:
                        return float(actual_value) != float(expected_value)
                    except (ValueError, TypeError):
                        pass
                return str(actual_value) != str(expected_value)

            elif operator == ConditionOperator.LESS_THAN:
                return float(actual_value) < float(expected_value)

            elif operator == ConditionOperator.GREATER_THAN:
                return float(actual_value) > float(expected_value)

            elif operator == ConditionOperator.LESS_THAN_OR_EQUAL:
                return float(actual_value) <= float(expected_value)

            elif operator == ConditionOperator.GREATER_THAN_OR_EQUAL:
                return float(actual_value) >= float(expected_value)

            else:
                self.logger.warning(f"Unknown operator: {operator}")
                return False

        except (ValueError, TypeError) as e:
            self.logger.warning(
                f"Error applying operator {operator}: {e}. "
                f"actual_value={actual_value}, expected_value={expected_value}"
            )
            return False

    def _measurement_result_fields(
        self,
        measurement: Optional[ConditionMeasurement],
        result: Optional[MeasurementComputation]
    ) -> Dict[str, Optional[Union[str, int]]]:
        """Build optional ConditionResult fields for measured values."""
        if not measurement:
            return {}

        rate_unit = measurement.rateUnit
        if measurement.type == MeasurementType.RATE_OF_CHANGE and rate_unit is None:
            rate_unit = RateUnit.PER_SECOND

        return {
            "measurementType": measurement.type.value,
            "measurementWindowSeconds": measurement.windowSeconds,
            "measurementRateUnit": rate_unit.value if rate_unit else None,
            "sampleCount": result.sample_count if result else None,
            "windowStart": self._format_timestamp(result.window_start) if result else None,
            "windowEnd": self._format_timestamp(result.window_end) if result else None,
        }

    def _format_timestamp(self, timestamp: Optional[datetime]) -> Optional[str]:
        """Format a datetime as an ISO 8601 UTC string."""
        if timestamp is None:
            return None
        if timestamp.tzinfo is None:
            timestamp = timestamp.replace(tzinfo=timezone.utc)
        return timestamp.astimezone(timezone.utc).isoformat().replace(
            '+00:00', 'Z')

    def _create_result(
        self,
        health_check: HealthCheck,
        status: HealthCheckStatus,
        scored_at: str,
        sensor_data_timestamp: Optional[str],
        rule_results: List[RuleResult],
        mission_context: Optional[Dict[str, str]] = None
    ) -> HealthCheckResult:
        """Create a HealthCheckResult with all fields populated."""
        return HealthCheckResult(
            healthCheckId=health_check.id,
            prettyName=health_check.prettyName,
            prettyDesc=health_check.prettyDesc,
            status=status,
            scoredAt=scored_at,
            sensorDataTimestamp=sensor_data_timestamp,
            ruleEvaluation=health_check.ruleEvaluation.value,
            ruleResults=rule_results,
            managerId=mission_context.get(
                'manager_id') if mission_context else None,
            userId=mission_context.get('user_id') if mission_context else None,
            missionId=mission_context.get(
                'mission_id') if mission_context else None
        )


def evaluate_health_check_from_sensor_data(
    health_check: HealthCheck,
    sensor_data: SensorData,
    mission_context: Optional[Dict[str, str]] = None,
    existing_store: Optional[SensorDataStore] = None
) -> HealthCheckResult:
    """
    Convenience function to evaluate a health check from a single sensor data item.

    Args:
        health_check: The health check to evaluate
        sensor_data: The sensor data to use
        mission_context: Optional mission context (manager_id, user_id, mission_id)
        existing_store: Optional existing sensor data store to update

    Returns:
        HealthCheckResult with evaluation results
    """
    store = existing_store or SensorDataStore()
    store.update(sensor_data)

    engine = HealthCheckEngine()
    return engine.evaluate_health_check(health_check, store, mission_context)
