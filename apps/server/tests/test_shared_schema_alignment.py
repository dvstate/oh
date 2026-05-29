import pytest
from pydantic import ValidationError

from shared.models import (
    Condition,
    ConditionOperator,
    FieldType,
    HealthCheck,
    HealthCheckStatus,
    HealthRule,
    RuleStatus,
    SensorField,
)


def make_rule(field_id: str = "disk_space_total_/boot/efi") -> HealthRule:
    return HealthRule(
        conditions=[
            Condition(
                sensorId="system_stats",
                fieldId=field_id,
                operator=ConditionOperator.GREATER_THAN,
                value=90,
            )
        ],
        status=RuleStatus.CRITICAL,
    )


def test_health_check_schema_accepts_manager_id_and_field_id_patterns():
    health_check = HealthCheck(
        id="engine.temp-check_1",
        prettyName="Engine Temperature",
        prettyDesc="Detects high engine temperature",
        defaultStatus=HealthCheckStatus.UNKNOWN,
        rules=[make_rule()],
        created_at="2026-05-26T12:00:00.000Z",
        updated_at="2026-05-26T12:30:00.000Z",
    )

    assert health_check.id == "engine.temp-check_1"
    assert health_check.rules[0].conditions[0].fieldId == "disk_space_total_/boot/efi"
    assert health_check.created_at == "2026-05-26T12:00:00.000Z"
    assert health_check.updated_at == "2026-05-26T12:30:00.000Z"


def test_health_check_schema_rejects_field_ids_outside_manager_pattern():
    with pytest.raises(ValidationError):
        HealthCheck(
            id="engine_temp",
            prettyName="Engine Temperature",
            prettyDesc="Detects high engine temperature",
            rules=[make_rule(field_id="disk.space.total")],
        )


def test_sensor_field_schema_matches_manager_field_id_pattern():
    field = SensorField(id="disk_space_total_/boot/efi", type=FieldType.FLOAT)

    assert field.id == "disk_space_total_/boot/efi"
    assert field.type == FieldType.FLOAT

    with pytest.raises(ValidationError):
        SensorField(id="disk.space.total", type=FieldType.FLOAT)


def test_sensor_field_schema_rejects_non_contract_field_types():
    with pytest.raises(ValidationError):
        SensorField(id="disk_space_total_/boot/efi", type="float")
