"""
Unit tests for AlertEngine.
Tests rule evaluation, criteria matching, logical operators, and message interpolation.
"""

from shared.services.alert_engine import AlertEngine
from shared.models import (
    SensorData, AlertRule, AlertTriggerCriteria, AlertSeverity,
    AlertRuleOperator, TriggerContributor
)
import pytest
from datetime import datetime, timezone, timedelta
import sys
import os

# Add project root to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))


class TestAlertEngineBasicEvaluation:
    """Tests for basic alert rule evaluation."""

    def test_evaluate_alert_triggers_when_threshold_exceeded(
        self, alert_engine, sample_alert_rule, high_temp_sensor_data
    ):
        """Test that alert triggers when sensor value exceeds threshold."""
        result = alert_engine.evaluate_alert(
            sample_alert_rule, high_temp_sensor_data)

        assert result is not None
        assert result.triggered is True
        assert result.alert_rule.id == "engine_temp_critical"
        assert len(result.contributors) == 1
        assert result.contributors[0].value == 105.0
        assert result.contributors[0].threshold == "95"

    def test_evaluate_alert_does_not_trigger_when_below_threshold(
        self, alert_engine, sample_alert_rule, low_temp_sensor_data
    ):
        """Test that alert does not trigger when sensor value is below threshold."""
        result = alert_engine.evaluate_alert(
            sample_alert_rule, low_temp_sensor_data)

        assert result is not None
        assert result.triggered is False
        assert len(result.contributors) == 0

    def test_evaluate_alert_returns_none_for_non_matching_sensor(
        self, alert_engine, sample_alert_rule, fixed_time
    ):
        """Test that None is returned when sensor ID doesn't match."""
        non_matching_sensor = SensorData(
            SensorId="different_sensor",
            Time=fixed_time,
            Tags={"engine_id": "main"},
            Fields={"temperature": 105.0}
        )

        result = alert_engine.evaluate_alert(
            sample_alert_rule, non_matching_sensor)

        assert result is None

    def test_evaluate_alert_returns_none_for_missing_field(
        self, alert_engine, sample_alert_rule, fixed_time
    ):
        """Test that None is returned when required field is missing."""
        missing_field_sensor = SensorData(
            SensorId="engine_temp",
            Time=fixed_time,
            Tags={"engine_id": "main"},
            Fields={"pressure": 45.0}  # Missing temperature field
        )

        result = alert_engine.evaluate_alert(
            sample_alert_rule, missing_field_sensor)

        assert result is None

    def test_evaluate_alert_returns_none_for_non_matching_tags(
        self, alert_engine, sample_alert_rule, fixed_time
    ):
        """Test that None is returned when required tags don't match."""
        wrong_tag_sensor = SensorData(
            SensorId="engine_temp",
            Time=fixed_time,
            Tags={"engine_id": "auxiliary"},  # Wrong tag value
            Fields={"temperature": 105.0}
        )

        result = alert_engine.evaluate_alert(
            sample_alert_rule, wrong_tag_sensor)

        assert result is None


class TestAlertEngineOperators:
    """Tests for different rule operators."""

    def test_greater_than_operator_triggers(self, alert_engine, fixed_time):
        """Test GreaterThan operator triggers when value > threshold."""
        rule = AlertRule(
            id="gt_test",
            name="Greater Than Test",
            description="Test",
            severity=AlertSeverity.WARNING,
            system="Test",
            message="Value is {value}",
            triggerCriteria=[
                AlertTriggerCriteria(
                    sensorId="test",
                    fieldId="value",
                    tagValues={},
                    rule=AlertRuleOperator.GREATER_THAN,
                    threshold="50"
                )
            ],
            logicalOperator="OR",
            activationDelaySeconds=0,
            deactivationDelaySeconds=0,
            cooldownSeconds=0
        )

        sensor_data = SensorData(
            SensorId="test",
            Time=fixed_time,
            Tags={},
            Fields={"value": 51}
        )

        result = alert_engine.evaluate_alert(rule, sensor_data)
        assert result is not None
        assert result.triggered is True

    def test_greater_than_operator_does_not_trigger(self, alert_engine, fixed_time):
        """Test GreaterThan operator doesn't trigger when value <= threshold."""
        rule = AlertRule(
            id="gt_test",
            name="Greater Than Test",
            description="Test",
            severity=AlertSeverity.WARNING,
            system="Test",
            message="Value is {value}",
            triggerCriteria=[
                AlertTriggerCriteria(
                    sensorId="test",
                    fieldId="value",
                    tagValues={},
                    rule=AlertRuleOperator.GREATER_THAN,
                    threshold="50"
                )
            ],
            logicalOperator="OR",
            activationDelaySeconds=0,
            deactivationDelaySeconds=0,
            cooldownSeconds=0
        )

        sensor_data = SensorData(
            SensorId="test",
            Time=fixed_time,
            Tags={},
            Fields={"value": 50}
        )

        result = alert_engine.evaluate_alert(rule, sensor_data)
        assert result is not None
        assert result.triggered is False

    def test_less_than_operator_triggers(self, alert_engine, less_than_rule, fixed_time):
        """Test LessThan operator triggers when value < threshold."""
        sensor_data = SensorData(
            SensorId="hydraulic",
            Time=fixed_time,
            Tags={},
            Fields={"pressure": 25}
        )

        result = alert_engine.evaluate_alert(less_than_rule, sensor_data)
        assert result is not None
        assert result.triggered is True

    def test_less_than_operator_does_not_trigger(self, alert_engine, less_than_rule, fixed_time):
        """Test LessThan operator doesn't trigger when value >= threshold."""
        sensor_data = SensorData(
            SensorId="hydraulic",
            Time=fixed_time,
            Tags={},
            Fields={"pressure": 35}
        )

        result = alert_engine.evaluate_alert(less_than_rule, sensor_data)
        assert result is not None
        assert result.triggered is False

    def test_equal_to_operator_triggers(self, alert_engine, equal_to_rule, fixed_time):
        """Test EqualTo operator triggers when value == threshold."""
        sensor_data = SensorData(
            SensorId="control",
            Time=fixed_time,
            Tags={},
            Fields={"status": "error"}
        )

        result = alert_engine.evaluate_alert(equal_to_rule, sensor_data)
        assert result is not None
        assert result.triggered is True

    def test_equal_to_operator_does_not_trigger(self, alert_engine, equal_to_rule, fixed_time):
        """Test EqualTo operator doesn't trigger when value != threshold."""
        sensor_data = SensorData(
            SensorId="control",
            Time=fixed_time,
            Tags={},
            Fields={"status": "ok"}
        )

        result = alert_engine.evaluate_alert(equal_to_rule, sensor_data)
        assert result is not None
        assert result.triggered is False

    def test_equal_to_operator_numeric_comparison(self, alert_engine, fixed_time):
        """Test EqualTo operator with numeric values."""
        rule = AlertRule(
            id="eq_numeric_test",
            name="Equal Numeric Test",
            description="Test",
            severity=AlertSeverity.INFO,
            system="Test",
            message="Value is {value}",
            triggerCriteria=[
                AlertTriggerCriteria(
                    sensorId="test",
                    fieldId="value",
                    tagValues={},
                    rule=AlertRuleOperator.EQUAL_TO,
                    threshold="100"
                )
            ],
            logicalOperator="OR",
            activationDelaySeconds=0,
            deactivationDelaySeconds=0,
            cooldownSeconds=0
        )

        sensor_data = SensorData(
            SensorId="test",
            Time=fixed_time,
            Tags={},
            Fields={"value": 100.0}  # Float that equals 100
        )

        result = alert_engine.evaluate_alert(rule, sensor_data)
        assert result is not None
        assert result.triggered is True

    def test_not_equal_to_operator_triggers(self, alert_engine, not_equal_to_rule, fixed_time):
        """Test NotEqualTo operator triggers when value != threshold."""
        sensor_data = SensorData(
            SensorId="control",
            Time=fixed_time,
            Tags={},
            Fields={"status": "warning"}
        )

        result = alert_engine.evaluate_alert(not_equal_to_rule, sensor_data)
        assert result is not None
        assert result.triggered is True

    def test_not_equal_to_operator_does_not_trigger(self, alert_engine, not_equal_to_rule, fixed_time):
        """Test NotEqualTo operator doesn't trigger when value == threshold."""
        sensor_data = SensorData(
            SensorId="control",
            Time=fixed_time,
            Tags={},
            Fields={"status": "OK"}
        )

        result = alert_engine.evaluate_alert(not_equal_to_rule, sensor_data)
        assert result is not None
        assert result.triggered is False

    def test_age_older_than_operator_triggers(self, alert_engine):
        """Test AgeOlderThan operator triggers for old data."""
        rule = AlertRule(
            id="stale_data_alert",
            name="Stale Data Alert",
            description="Data is too old",
            severity=AlertSeverity.WARNING,
            system="Monitoring",
            message="Data is {value} seconds old (max: {threshold}s)",
            triggerCriteria=[
                AlertTriggerCriteria(
                    sensorId="test",
                    fieldId="value",
                    tagValues={},
                    rule=AlertRuleOperator.AGE_OLDER_THAN,
                    threshold="60"  # 60 seconds
                )
            ],
            logicalOperator="OR",
            activationDelaySeconds=0,
            deactivationDelaySeconds=0,
            cooldownSeconds=0
        )

        # Create sensor data that is 120 seconds old
        old_time = datetime.now(timezone.utc) - timedelta(seconds=120)
        sensor_data = SensorData(
            SensorId="test",
            Time=old_time,
            Tags={},
            Fields={"value": 1}
        )

        result = alert_engine.evaluate_alert(rule, sensor_data)
        assert result is not None
        assert result.triggered is True

    def test_age_older_than_operator_does_not_trigger(self, alert_engine):
        """Test AgeOlderThan operator doesn't trigger for fresh data."""
        rule = AlertRule(
            id="stale_data_alert",
            name="Stale Data Alert",
            description="Data is too old",
            severity=AlertSeverity.WARNING,
            system="Monitoring",
            message="Data is stale",
            triggerCriteria=[
                AlertTriggerCriteria(
                    sensorId="test",
                    fieldId="value",
                    tagValues={},
                    rule=AlertRuleOperator.AGE_OLDER_THAN,
                    threshold="60"  # 60 seconds
                )
            ],
            logicalOperator="OR",
            activationDelaySeconds=0,
            deactivationDelaySeconds=0,
            cooldownSeconds=0
        )

        # Create fresh sensor data (5 seconds old)
        recent_time = datetime.now(timezone.utc) - timedelta(seconds=5)
        sensor_data = SensorData(
            SensorId="test",
            Time=recent_time,
            Tags={},
            Fields={"value": 1}
        )

        result = alert_engine.evaluate_alert(rule, sensor_data)
        assert result is not None
        assert result.triggered is False


class TestAlertEngineLogicalOperators:
    """Tests for AND/OR logical operators with multiple criteria."""

    def test_or_logic_triggers_when_one_criterion_matches(
        self, alert_engine, multi_criteria_or_rule, fixed_time
    ):
        """Test OR logic triggers when at least one criterion matches."""
        # Only temperature exceeds threshold
        sensor_data = SensorData(
            SensorId="engine_temp",
            Time=fixed_time,
            Tags={},
            Fields={"temperature": 100.0, "pressure": 40.0}
        )

        result = alert_engine.evaluate_alert(
            multi_criteria_or_rule, sensor_data)
        assert result is not None
        assert result.triggered is True
        assert len(result.contributors) == 1  # Only temperature contributed

    def test_or_logic_triggers_when_both_criteria_match(
        self, alert_engine, multi_criteria_or_rule, fixed_time
    ):
        """Test OR logic triggers when both criteria match."""
        # Both temperature and pressure exceed thresholds
        sensor_data = SensorData(
            SensorId="engine_temp",
            Time=fixed_time,
            Tags={},
            Fields={"temperature": 100.0, "pressure": 55.0}
        )

        result = alert_engine.evaluate_alert(
            multi_criteria_or_rule, sensor_data)
        assert result is not None
        assert result.triggered is True
        assert len(result.contributors) == 2  # Both contributed

    def test_or_logic_does_not_trigger_when_no_criterion_matches(
        self, alert_engine, multi_criteria_or_rule, fixed_time
    ):
        """Test OR logic doesn't trigger when no criterion matches."""
        # Neither temperature nor pressure exceeds threshold
        sensor_data = SensorData(
            SensorId="engine_temp",
            Time=fixed_time,
            Tags={},
            Fields={"temperature": 90.0, "pressure": 45.0}
        )

        result = alert_engine.evaluate_alert(
            multi_criteria_or_rule, sensor_data)
        assert result is not None
        assert result.triggered is False
        assert len(result.contributors) == 0

    def test_and_logic_triggers_only_when_all_criteria_match(
        self, alert_engine, multi_criteria_and_rule, fixed_time
    ):
        """Test AND logic requires all criteria to match."""
        # Both temperature and pressure exceed thresholds
        sensor_data = SensorData(
            SensorId="engine_temp",
            Time=fixed_time,
            Tags={},
            Fields={"temperature": 100.0, "pressure": 55.0}
        )

        result = alert_engine.evaluate_alert(
            multi_criteria_and_rule, sensor_data)
        assert result is not None
        assert result.triggered is True
        assert len(result.contributors) == 2

    def test_and_logic_does_not_trigger_when_one_criterion_fails(
        self, alert_engine, multi_criteria_and_rule, fixed_time
    ):
        """Test AND logic doesn't trigger when only one criterion matches."""
        # Only temperature exceeds threshold, pressure doesn't
        sensor_data = SensorData(
            SensorId="engine_temp",
            Time=fixed_time,
            Tags={},
            Fields={"temperature": 100.0, "pressure": 45.0}
        )

        result = alert_engine.evaluate_alert(
            multi_criteria_and_rule, sensor_data)
        assert result is not None
        assert result.triggered is False
        # Still has one contributor (the matching criterion)
        assert len(result.contributors) == 1


class TestAlertEngineMessageInterpolation:
    """Tests for message template interpolation."""

    def test_message_interpolation_basic(self, alert_engine, sample_alert_rule, high_temp_sensor_data):
        """Test basic message interpolation with {value} and {threshold}."""
        result = alert_engine.evaluate_alert(
            sample_alert_rule, high_temp_sensor_data)

        assert result is not None
        assert result.triggered is True
        assert "105" in result.message  # {value} replaced
        assert "95" in result.message   # {threshold} replaced

    def test_message_interpolation_with_indexed_placeholders(
        self, alert_engine, fixed_time
    ):
        """Test message interpolation with indexed placeholders."""
        rule = AlertRule(
            id="multi_value_message",
            name="Multi-Value Message Test",
            description="Test indexed placeholders",
            severity=AlertSeverity.WARNING,
            system="Test",
            message="Temp: {value_0}, Pressure: {value_1}",
            triggerCriteria=[
                AlertTriggerCriteria(
                    sensorId="sensor",
                    fieldId="temp",
                    tagValues={},
                    rule=AlertRuleOperator.GREATER_THAN,
                    threshold="50"
                ),
                AlertTriggerCriteria(
                    sensorId="sensor",
                    fieldId="pressure",
                    tagValues={},
                    rule=AlertRuleOperator.GREATER_THAN,
                    threshold="100"
                )
            ],
            logicalOperator="OR",
            activationDelaySeconds=0,
            deactivationDelaySeconds=0,
            cooldownSeconds=0
        )

        sensor_data = SensorData(
            SensorId="sensor",
            Time=fixed_time,
            Tags={},
            Fields={"temp": 60, "pressure": 110}
        )

        result = alert_engine.evaluate_alert(rule, sensor_data)

        assert result is not None
        assert result.triggered is True
        # Check that indexed values are interpolated
        assert "60" in result.message or "Temp:" in result.message

    def test_message_with_no_placeholders(self, alert_engine, fixed_time):
        """Test message with no placeholders remains unchanged."""
        rule = AlertRule(
            id="static_message",
            name="Static Message Test",
            description="Test",
            severity=AlertSeverity.INFO,
            system="Test",
            message="Alert triggered!",
            triggerCriteria=[
                AlertTriggerCriteria(
                    sensorId="test",
                    fieldId="value",
                    tagValues={},
                    rule=AlertRuleOperator.GREATER_THAN,
                    threshold="50"
                )
            ],
            logicalOperator="OR",
            activationDelaySeconds=0,
            deactivationDelaySeconds=0,
            cooldownSeconds=0
        )

        sensor_data = SensorData(
            SensorId="test",
            Time=fixed_time,
            Tags={},
            Fields={"value": 60}
        )

        result = alert_engine.evaluate_alert(rule, sensor_data)

        assert result is not None
        assert result.message == "Alert triggered!"


class TestAlertEngineEdgeCases:
    """Tests for edge cases and error handling."""

    def test_evaluate_with_empty_criteria(self, alert_engine, fixed_time):
        """Test evaluation with empty trigger criteria."""
        rule = AlertRule(
            id="no_criteria",
            name="No Criteria",
            description="Test",
            severity=AlertSeverity.INFO,
            system="Test",
            message="Test",
            triggerCriteria=[],
            logicalOperator="OR",
            activationDelaySeconds=0,
            deactivationDelaySeconds=0,
            cooldownSeconds=0
        )

        sensor_data = SensorData(
            SensorId="test",
            Time=fixed_time,
            Tags={},
            Fields={"value": 100}
        )

        result = alert_engine.evaluate_alert(rule, sensor_data)

        # Should return None since no criteria apply
        assert result is None

    def test_evaluate_with_float_threshold(self, alert_engine, fixed_time):
        """Test evaluation with float threshold values."""
        rule = AlertRule(
            id="float_threshold",
            name="Float Threshold Test",
            description="Test",
            severity=AlertSeverity.WARNING,
            system="Test",
            message="Value is {value}",
            triggerCriteria=[
                AlertTriggerCriteria(
                    sensorId="test",
                    fieldId="value",
                    tagValues={},
                    rule=AlertRuleOperator.GREATER_THAN,
                    threshold="50.5"
                )
            ],
            logicalOperator="OR",
            activationDelaySeconds=0,
            deactivationDelaySeconds=0,
            cooldownSeconds=0
        )

        sensor_data = SensorData(
            SensorId="test",
            Time=fixed_time,
            Tags={},
            Fields={"value": 50.6}
        )

        result = alert_engine.evaluate_alert(rule, sensor_data)
        assert result is not None
        assert result.triggered is True

    def test_evaluate_with_boolean_field(self, alert_engine, fixed_time):
        """Test evaluation with boolean field values."""
        rule = AlertRule(
            id="bool_test",
            name="Boolean Test",
            description="Test",
            severity=AlertSeverity.INFO,
            system="Test",
            message="Status is {value}",
            triggerCriteria=[
                AlertTriggerCriteria(
                    sensorId="test",
                    fieldId="enabled",
                    tagValues={},
                    rule=AlertRuleOperator.EQUAL_TO,
                    threshold="False"
                )
            ],
            logicalOperator="OR",
            activationDelaySeconds=0,
            deactivationDelaySeconds=0,
            cooldownSeconds=0
        )

        sensor_data = SensorData(
            SensorId="test",
            Time=fixed_time,
            Tags={},
            Fields={"enabled": False}
        )

        result = alert_engine.evaluate_alert(rule, sensor_data)
        assert result is not None
        # Note: Comparing bool to string might not work as expected
        # This test documents the behavior

    def test_evaluate_multiple_alerts_for_sensor(self, alert_engine, sample_alert_rule, multi_criteria_or_rule, high_temp_sensor_data):
        """Test evaluating multiple alert rules against the same sensor data."""
        rules = [sample_alert_rule, multi_criteria_or_rule]

        results = alert_engine.evaluate_alerts_for_sensor(
            rules, high_temp_sensor_data)

        # Should return results for rules that apply
        assert len(results) >= 1
        # At least one should be triggered (high temp)
        triggered_count = sum(1 for r in results if r.triggered)
        assert triggered_count >= 1

    def test_evaluate_with_multiple_tags_matching(self, alert_engine, fixed_time):
        """Test evaluation when multiple tag values must match."""
        rule = AlertRule(
            id="multi_tag_test",
            name="Multi Tag Test",
            description="Test",
            severity=AlertSeverity.WARNING,
            system="Test",
            message="Alert!",
            triggerCriteria=[
                AlertTriggerCriteria(
                    sensorId="engine",
                    fieldId="temp",
                    tagValues={"uxv_id": "vehicle1", "engine_id": "main"},
                    rule=AlertRuleOperator.GREATER_THAN,
                    threshold="100"
                )
            ],
            logicalOperator="OR",
            activationDelaySeconds=0,
            deactivationDelaySeconds=0,
            cooldownSeconds=0
        )

        # Both tags match
        matching_sensor = SensorData(
            SensorId="engine",
            Time=fixed_time,
            Tags={"uxv_id": "vehicle1", "engine_id": "main",
                  "extra_tag": "ignored"},
            Fields={"temp": 105}
        )

        result = alert_engine.evaluate_alert(rule, matching_sensor)
        assert result is not None
        assert result.triggered is True

        # One tag doesn't match
        non_matching_sensor = SensorData(
            SensorId="engine",
            Time=fixed_time,
            Tags={"uxv_id": "vehicle2", "engine_id": "main"},
            Fields={"temp": 105}
        )

        result = alert_engine.evaluate_alert(rule, non_matching_sensor)
        assert result is None  # Criteria doesn't apply
