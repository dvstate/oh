"""
Alert Engine - Evaluates alert rules against sensor data.
Determines if alert trigger criteria are met and generates trigger results.
"""

import logging
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional, Union

from ..models import (
    SensorData, AlertRule, AlertTriggerCriteria,
    AlertRuleOperator, TriggerContributor, AlertTriggerResult
)


logger = logging.getLogger(__name__)


def utc_now() -> datetime:
    """Get current UTC datetime with timezone info"""
    return datetime.now(timezone.utc)


class AlertEngine:
    """
    Engine for evaluating alert rules against sensor data.
    Handles all rule types, logical operators (AND/OR), and message interpolation.
    """

    def __init__(self):
        self.logger = logging.getLogger(f"{__name__}.AlertEngine")

    def evaluate_alert(
        self,
        rule: AlertRule,
        sensor_data: SensorData
    ) -> Optional[AlertTriggerResult]:
        """
        Evaluate an alert rule against sensor data.

        Args:
            rule: Alert rule to evaluate
            sensor_data: Sensor data to evaluate against

        Returns:
            AlertTriggerResult if rule matches sensor, None if sensor doesn't apply
        """
        try:
            # Check which criteria match this sensor data
            matching_contributors: List[TriggerContributor] = []
            applicable_criteria_count = 0

            for criteria in rule.triggerCriteria:
                # Check if this criteria applies to this sensor data
                if not self._criteria_applies_to_sensor(criteria, sensor_data):
                    continue

                applicable_criteria_count += 1

                # Check if the criteria is triggered
                is_triggered, value = self._check_criteria(
                    criteria, sensor_data)

                if is_triggered:
                    # Create contributor for this triggered criterion
                    contributor = TriggerContributor(
                        sensor_id=sensor_data.SensorId,
                        field_id=criteria.fieldId,
                        value=value,
                        threshold=criteria.threshold,
                        timestamp=sensor_data.Time
                    )
                    matching_contributors.append(contributor)
                    self.logger.debug(
                        f"Criterion triggered: {criteria.sensorId}.{criteria.fieldId} "
                        f"{criteria.rule.value} {criteria.threshold} (actual: {value})"
                    )

            # If no criteria applied to this sensor, return None
            if applicable_criteria_count == 0:
                return None

            # Apply logical operator to determine if alert is triggered
            is_triggered = self._apply_logical_operator(
                rule.logicalOperator,
                len(matching_contributors),
                applicable_criteria_count
            )

            # Generate interpolated message if triggered
            message = None
            if is_triggered and matching_contributors:
                message = self._interpolate_message(
                    rule.message, matching_contributors)

            return AlertTriggerResult(
                triggered=is_triggered,
                alert_rule=rule,
                contributors=matching_contributors,
                message=message
            )

        except Exception as e:
            self.logger.error(f"Error evaluating alert rule {rule.id}: {e}")
            return None

    def _criteria_applies_to_sensor(
        self,
        criteria: AlertTriggerCriteria,
        sensor_data: SensorData
    ) -> bool:
        """
        Check if a criteria definition applies to the given sensor data.
        A criteria applies if:
        - Sensor ID matches
        - Field ID exists in sensor data
        - All specified tags match

        Args:
            criteria: The trigger criteria
            sensor_data: The sensor data to check

        Returns:
            True if criteria applies to this sensor data
        """
        # Check sensor ID match
        if criteria.sensorId != sensor_data.SensorId:
            return False

        # Check if field exists in sensor data
        if criteria.fieldId not in sensor_data.Fields:
            return False

        # Check tag values match (all specified tags must match)
        for tag_key, tag_value in criteria.tagValues.items():
            if sensor_data.Tags.get(tag_key) != tag_value:
                return False

        return True

    def _check_criteria(
        self,
        criteria: AlertTriggerCriteria,
        sensor_data: SensorData
    ) -> tuple[bool, Any]:
        """
        Check if a single criterion is triggered.

        Args:
            criteria: The trigger criteria
            sensor_data: The sensor data to check

        Returns:
            Tuple of (is_triggered, actual_value)

        Note:
            Array fields are not supported for alert evaluation.
            If a criteria targets an array field, a warning is logged and (False, None) is returned.
        """
        field_value = sensor_data.Fields.get(criteria.fieldId)
        if field_value is None:
            return False, None

        # Skip array fields - they are not compatible with alert rules
        if isinstance(field_value, list):
            self.logger.warning(
                f"Alert trigger criteria targets array field '{criteria.fieldId}' "
                f"in sensor '{sensor_data.SensorId}'. Array fields cannot be evaluated "
                f"with alert rules. This field will be skipped."
            )
            return False, None

        try:
            is_triggered = self._apply_rule(
                criteria.rule, field_value, criteria.threshold, sensor_data)
            return is_triggered, field_value
        except Exception as e:
            self.logger.warning(f"Error checking criteria: {e}")
            return False, field_value

    def _apply_rule(
        self,
        rule: AlertRuleOperator,
        field_value: Any,
        threshold: str,
        sensor_data: SensorData
    ) -> bool:
        """
        Apply a rule operator to compare field value against threshold.

        Args:
            rule: The rule operator
            field_value: Actual sensor field value
            threshold: Threshold value from criteria
            sensor_data: Full sensor data (for age calculations)

        Returns:
            True if rule condition is met, False otherwise
        """
        try:
            if rule == AlertRuleOperator.LESS_THAN:
                return float(field_value) < float(threshold)

            elif rule == AlertRuleOperator.GREATER_THAN:
                return float(field_value) > float(threshold)

            elif rule == AlertRuleOperator.EQUAL_TO:
                # Handle different data types
                if isinstance(field_value, (int, float)):
                    return float(field_value) == float(threshold)
                else:
                    return str(field_value) == str(threshold)

            elif rule == AlertRuleOperator.NOT_EQUAL_TO:
                # Handle different data types
                if isinstance(field_value, (int, float)):
                    return float(field_value) != float(threshold)
                else:
                    return str(field_value) != str(threshold)

            elif rule == AlertRuleOperator.AGE_OLDER_THAN:
                # Compare sensor data age with threshold (in seconds)
                current_time = utc_now()
                sensor_time = sensor_data.Time

                # Ensure timezone awareness
                if sensor_time.tzinfo is None:
                    sensor_time = sensor_time.replace(tzinfo=timezone.utc)

                age_seconds = (current_time - sensor_time).total_seconds()
                return age_seconds > float(threshold)

            else:
                self.logger.warning(f"Unknown rule operator: {rule}")
                return False

        except (ValueError, TypeError) as e:
            self.logger.warning(f"Error applying rule {rule}: {e}")
            return False

    def _apply_logical_operator(
        self,
        operator: str,
        triggered_count: int,
        total_applicable: int
    ) -> bool:
        """
        Apply logical operator to determine overall trigger status.

        Args:
            operator: 'AND' or 'OR'
            triggered_count: Number of criteria that were triggered
            total_applicable: Total number of applicable criteria

        Returns:
            True if alert should be triggered based on logical operator
        """
        if total_applicable == 0:
            return False

        operator = operator.upper()

        if operator == "OR":
            # At least one criterion must be triggered
            return triggered_count > 0
        elif operator == "AND":
            # All applicable criteria must be triggered
            return triggered_count == total_applicable
        else:
            self.logger.warning(
                f"Unknown logical operator: {operator}, defaulting to OR")
            return triggered_count > 0

    def _interpolate_message(
        self,
        template: str,
        contributors: List[TriggerContributor]
    ) -> str:
        """
        Interpolate alert message template with actual values.

        Supports placeholders:
        - {value}: First contributor's value
        - {threshold}: First contributor's threshold
        - {sensor_id}: First contributor's sensor ID
        - {field_id}: First contributor's field ID
        - {value_N}: Nth contributor's value (0-indexed)
        - {threshold_N}: Nth contributor's threshold (0-indexed)

        Args:
            template: Message template string
            contributors: List of trigger contributors

        Returns:
            Interpolated message string
        """
        if not contributors:
            return template

        message = template

        # Replace primary placeholders with first contributor's values
        first = contributors[0]
        message = message.replace("{value}", str(first.value))
        message = message.replace("{threshold}", str(first.threshold))
        message = message.replace("{sensor_id}", first.sensor_id)
        message = message.replace("{field_id}", first.field_id)

        # Replace indexed placeholders
        for i, contrib in enumerate(contributors):
            message = message.replace(f"{{value_{i}}}", str(contrib.value))
            message = message.replace(
                f"{{threshold_{i}}}", str(contrib.threshold))
            message = message.replace(f"{{sensor_id_{i}}}", contrib.sensor_id)
            message = message.replace(f"{{field_id_{i}}}", contrib.field_id)

        return message

    def evaluate_alerts_for_sensor(
        self,
        rules: List[AlertRule],
        sensor_data: SensorData
    ) -> List[AlertTriggerResult]:
        """
        Evaluate multiple alert rules against a single sensor data point.

        Args:
            rules: List of alert rules to evaluate
            sensor_data: Sensor data to evaluate against

        Returns:
            List of AlertTriggerResult for rules that applied to this sensor
        """
        results = []

        for rule in rules:
            result = self.evaluate_alert(rule, sensor_data)
            if result is not None:
                results.append(result)

                if result.triggered:
                    self.logger.info(
                        f"Alert {rule.id} triggered: {result.message or 'No message'}"
                    )

        return results
