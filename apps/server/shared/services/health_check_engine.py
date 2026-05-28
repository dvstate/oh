"""
Health Check Engine for evaluating health checks.
Supports multi-tier thresholds, AND/OR condition logic, and WORST/FIRST_MATCH evaluation.
"""

import logging
from datetime import datetime, timezone
from typing import Dict, List, Optional, Tuple, Union, Any

from ..models import (
    SensorData, HealthCheck, HealthRule, Condition,
    HealthCheckStatus, RuleStatus, ConditionOperator, ConditionLogic,
    RuleEvaluation, HEALTH_STATUS_PRIORITY,
    HealthCheckResult, RuleResult, ConditionResult
)
from ..utils.logging_utils import setup_logging


logger = setup_logging("health-check-engine")


class SensorDataStore:
    """
    Stores sensor data values for health check evaluation.
    Tracks values with timestamps for staleness detection.
    """

    def __init__(self):
        # Key: (sensor_id, field_id, frozenset of tag_values) -> (value, timestamp)
        self._data: Dict[Tuple[str, str, frozenset], Tuple[Any, datetime]] = {}

    def update(self, sensor_data: SensorData) -> None:
        """Update store with new sensor data."""
        sensor_id = sensor_data.SensorId
        timestamp = sensor_data.Time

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
            self._data[key] = (value, timestamp)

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
        # If no tag filters, search all entries for matching sensor/field
        if tag_values is None or not tag_values:
            for key, (value, timestamp) in self._data.items():
                if key[0] == sensor_id and key[1] == field_id:
                    return value, timestamp
            return None, None

        # With tag filters, need to match all specified tags
        tag_items = frozenset(tag_values.items())

        for key, (value, timestamp) in self._data.items():
            if key[0] == sensor_id and key[1] == field_id:
                # Check if all required tags are present
                if tag_items.issubset(key[2]):
                    return value, timestamp

        return None, None

    def clear(self) -> None:
        """Clear all stored data."""
        self._data.clear()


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
        # Get sensor value
        value, timestamp = sensor_data_store.get_value(
            condition.sensorId,
            condition.fieldId,
            condition.tagValues
        )

        # Handle missing data
        if value is None:
            self.logger.debug(
                f"Missing data for condition: sensor={condition.sensorId}, "
                f"field={condition.fieldId}, tags={condition.tagValues}"
            )
            return ConditionResult(
                sensorId=condition.sensorId,
                fieldId=condition.fieldId,
                tagValues=condition.tagValues,
                actualValue=None,
                valueTimestamp=None,
                operator=condition.operator.value,
                expectedValue=condition.value,
                passed=False
            ), False, True, None

        # Convert timestamp to ISO string
        timestamp_str = timestamp.isoformat().replace(
            '+00:00', 'Z') if timestamp else None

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
            passed=passed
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
