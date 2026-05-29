import runpy
from pathlib import Path

from shared.models import (
    ConditionLogic,
    ConditionOperator,
    FieldType,
    HealthCheck,
    HealthCheckStatus,
    RuleEvaluation,
    RuleStatus,
)


REPO_ROOT = Path(__file__).resolve().parents[3]
CONTRACT_SCHEMAS = runpy.run_path(
    str(REPO_ROOT / "packages" / "contracts" / "generated" / "python" / "schemas.py")
)["SCHEMAS"]


def enum_values(schema):
    return set(schema["enum"])


def resolve_ref(schema, ref):
    pointer = ref.split("#", 1)[1]
    value = schema
    for segment in pointer.removeprefix("/").split("/"):
        value = value[segment]
    return value


def test_server_health_check_enums_match_contract_schema():
    schema = CONTRACT_SCHEMAS["HealthCheck"]
    defs = schema["$defs"]

    assert {item.value for item in HealthCheckStatus} == enum_values(defs["healthStatus"])
    assert {item.value for item in RuleStatus} == enum_values(defs["ruleStatus"])
    assert {item.value for item in ConditionOperator} == enum_values(defs["conditionOperator"])
    assert {item.value for item in ConditionLogic} == enum_values(defs["conditionLogic"])
    assert {item.value for item in RuleEvaluation} == enum_values(defs["ruleEvaluation"])


def test_server_health_check_model_contains_contract_required_fields():
    schema = CONTRACT_SCHEMAS["HealthCheck"]

    assert set(schema["required"]).issubset(HealthCheck.model_fields)
    assert "type" not in schema["properties"]
    assert "defaultValue" not in schema["properties"]
    assert "scoringMethod" not in schema["properties"]
    assert "scoringCriteria" not in schema["properties"]


def test_server_sensor_field_type_matches_contract_schema():
    mission_schema = CONTRACT_SCHEMAS["Mission"]
    field_schema = mission_schema["$defs"]["field"]
    field_type_schema = field_schema["properties"]["type"]

    assert {item.value for item in FieldType} == enum_values(field_type_schema)


def test_server_health_rule_contract_references_current_rule_shape():
    schema = CONTRACT_SCHEMAS["HealthCheck"]
    health_rule_schema = resolve_ref(schema, schema["properties"]["rules"]["items"]["$ref"])

    assert set(health_rule_schema["required"]) == {"conditions", "conditionLogic", "status"}
    assert "scoringMethod" not in health_rule_schema["properties"]
    assert "scoringCriteria" not in health_rule_schema["properties"]
