from datetime import datetime, timedelta, timezone
from typing import Optional

import pytest

from shared.models import (
    Condition,
    ConditionMeasurement,
    ConditionOperator,
    HealthCheck,
    HealthCheckStatus,
    HealthRule,
    MeasurementType,
    RateUnit,
    RuleStatus,
)
from shared.models import SensorData
from shared.services.health_check_engine import HealthCheckEngine, SensorDataStore


def make_sensor_data(value, timestamp: datetime) -> SensorData:
    return SensorData(
        SensorId="engine",
        Time=timestamp,
        Tags={"engine_id": "main"},
        Fields={"temperature": value},
    )


def add_samples(store: SensorDataStore, *values_and_offsets) -> None:
    now = datetime.now(timezone.utc)
    for value, seconds_ago in values_and_offsets:
        store.update(make_sensor_data(value, now - timedelta(seconds=seconds_ago)))


def make_health_check(
    measurement: Optional[ConditionMeasurement],
    operator: ConditionOperator,
    value,
    staleness_threshold_seconds: int = 90,
) -> HealthCheck:
    return HealthCheck(
        id="engine_temperature",
        prettyName="Engine Temperature",
        prettyDesc="Engine temperature rule",
        defaultStatus=HealthCheckStatus.HEALTHY,
        stalenessThresholdSeconds=staleness_threshold_seconds,
        rules=[
            HealthRule(
                conditions=[
                    Condition(
                        sensorId="engine",
                        fieldId="temperature",
                        tagValues={"engine_id": "main"},
                        measurement=measurement,
                        operator=operator,
                        value=value,
                    )
                ],
                status=RuleStatus.CRITICAL,
            )
        ],
    )


def condition_result(result):
    return result.ruleResults[0].conditionResults[0]


def test_instantaneous_conditions_still_use_latest_value():
    store = SensorDataStore()
    add_samples(store, (10, 20), (30, 5))
    health_check = make_health_check(
        measurement=None,
        operator=ConditionOperator.LESS_THAN,
        value=20,
    )

    result = HealthCheckEngine().evaluate_health_check(health_check, store)

    assert result.status == HealthCheckStatus.HEALTHY
    assert condition_result(result).actualValue == 30
    assert condition_result(result).measurementType is None


def test_rolling_average_compares_average_in_window():
    store = SensorDataStore()
    add_samples(store, (10, 50), (20, 30), (30, 10))
    health_check = make_health_check(
        measurement=ConditionMeasurement(
            type=MeasurementType.ROLLING_AVERAGE,
            windowSeconds=60,
        ),
        operator=ConditionOperator.GREATER_THAN,
        value=15,
    )

    result = HealthCheckEngine().evaluate_health_check(health_check, store)
    condition = condition_result(result)

    assert result.status == HealthCheckStatus.CRITICAL
    assert condition.actualValue == pytest.approx(20)
    assert condition.measurementType == "ROLLING_AVERAGE"
    assert condition.measurementWindowSeconds == 60
    assert condition.sampleCount == 3


def test_rate_of_change_applies_rate_unit():
    store = SensorDataStore()
    add_samples(store, (10, 60), (16, 30))
    health_check = make_health_check(
        measurement=ConditionMeasurement(
            type=MeasurementType.RATE_OF_CHANGE,
            windowSeconds=120,
            rateUnit=RateUnit.PER_MINUTE,
        ),
        operator=ConditionOperator.GREATER_THAN_OR_EQUAL,
        value=12,
    )

    result = HealthCheckEngine().evaluate_health_check(health_check, store)
    condition = condition_result(result)

    assert result.status == HealthCheckStatus.CRITICAL
    assert condition.actualValue == pytest.approx(12)
    assert condition.measurementType == "RATE_OF_CHANGE"
    assert condition.measurementRateUnit == "PER_MINUTE"


def test_min_and_max_capture_transient_extremes():
    store = SensorDataStore()
    add_samples(store, (24, 50), (19, 30), (92, 10))

    min_check = make_health_check(
        measurement=ConditionMeasurement(type=MeasurementType.MIN, windowSeconds=60),
        operator=ConditionOperator.LESS_THAN,
        value=20,
    )
    max_check = make_health_check(
        measurement=ConditionMeasurement(type=MeasurementType.MAX, windowSeconds=60),
        operator=ConditionOperator.GREATER_THAN,
        value=90,
    )

    min_result = HealthCheckEngine().evaluate_health_check(min_check, store)
    max_result = HealthCheckEngine().evaluate_health_check(max_check, store)

    assert min_result.status == HealthCheckStatus.CRITICAL
    assert condition_result(min_result).actualValue == pytest.approx(19)
    assert max_result.status == HealthCheckStatus.CRITICAL
    assert condition_result(max_result).actualValue == pytest.approx(92)


def test_delta_compares_newest_minus_oldest():
    store = SensorDataStore()
    add_samples(store, (50, 60), (42, 10))
    health_check = make_health_check(
        measurement=ConditionMeasurement(type=MeasurementType.DELTA, windowSeconds=120),
        operator=ConditionOperator.LESS_THAN_OR_EQUAL,
        value=-8,
    )

    result = HealthCheckEngine().evaluate_health_check(health_check, store)

    assert result.status == HealthCheckStatus.CRITICAL
    assert condition_result(result).actualValue == pytest.approx(-8)


def test_count_compares_sample_count_in_window():
    store = SensorDataStore()
    add_samples(store, (10, 50), (12, 30), (14, 10))
    health_check = make_health_check(
        measurement=ConditionMeasurement(type=MeasurementType.COUNT, windowSeconds=60),
        operator=ConditionOperator.GREATER_THAN_OR_EQUAL,
        value=3,
    )

    result = HealthCheckEngine().evaluate_health_check(health_check, store)
    condition = condition_result(result)

    assert result.status == HealthCheckStatus.CRITICAL
    assert condition.actualValue == 3
    assert condition.sampleCount == 3


def test_measurements_with_insufficient_samples_return_unknown():
    store = SensorDataStore()
    add_samples(store, (10, 10))
    health_check = make_health_check(
        measurement=ConditionMeasurement(
            type=MeasurementType.RATE_OF_CHANGE,
            windowSeconds=60,
        ),
        operator=ConditionOperator.GREATER_THAN,
        value=1,
    )

    result = HealthCheckEngine().evaluate_health_check(health_check, store)
    condition = condition_result(result)

    assert result.status == HealthCheckStatus.UNKNOWN
    assert condition.actualValue is None
    assert condition.sampleCount == 1
    assert condition.measurementRateUnit == "PER_SECOND"


def test_measured_conditions_still_respect_staleness_threshold():
    store = SensorDataStore()
    add_samples(store, (100, 40))
    health_check = make_health_check(
        measurement=ConditionMeasurement(
            type=MeasurementType.ROLLING_AVERAGE,
            windowSeconds=120,
        ),
        operator=ConditionOperator.GREATER_THAN,
        value=90,
        staleness_threshold_seconds=5,
    )

    result = HealthCheckEngine().evaluate_health_check(health_check, store)

    assert result.status == HealthCheckStatus.UNKNOWN
    assert condition_result(result).actualValue == pytest.approx(100)


def test_non_numeric_measurements_return_unknown():
    store = SensorDataStore()
    add_samples(store, ("hot", 10))
    health_check = make_health_check(
        measurement=ConditionMeasurement(
            type=MeasurementType.ROLLING_AVERAGE,
            windowSeconds=60,
        ),
        operator=ConditionOperator.GREATER_THAN,
        value=90,
    )

    result = HealthCheckEngine().evaluate_health_check(health_check, store)
    condition = condition_result(result)

    assert result.status == HealthCheckStatus.UNKNOWN
    assert condition.actualValue is None
    assert condition.sampleCount == 1
