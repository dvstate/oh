import { z } from "zod";
import { idSchema, fieldIdSchema, requiredDescriptionSchema } from "../common/validation.schema.js";

export const HealthCheckTypeSchema = z.enum(["BOOL", "PERCENT", "SCORE"], {
  required_error: "Health check type is required",
  invalid_type_error: "Health check type must be one of: BOOL, PERCENT, SCORE",
});

export const ScoringMethodSchema = z.enum(["RULE_BASED", "AS_REPORTED"], {
  required_error: "Scoring method is required",
  invalid_type_error: "Scoring method must be one of: RULE_BASED, AS_REPORTED",
});

export const ScoringRuleSchema = z.enum(["EqualTo", "LessThan", "GreaterThan", "AgeOlderThan"], {
  required_error: "Scoring rule is required",
  invalid_type_error: "Scoring rule must be one of: EqualTo, LessThan, GreaterThan, AgeOlderThan",
});

// Export enum values for easy access with dot notation
export const HealthCheckTypeEnum = HealthCheckTypeSchema.enum;
export const ScoringMethodEnum = ScoringMethodSchema.enum;
export const ScoringRuleEnum = ScoringRuleSchema.enum;

export const HealthStatusSchema = z.enum(["HEALTHY", "DEGRADED", "WARNING", "CRITICAL", "UNKNOWN"], {
  required_error: "Health status is required",
  invalid_type_error: "Health status must be one of: HEALTHY, DEGRADED, WARNING, CRITICAL, UNKNOWN",
});

export const RuleStatusSchema = z.enum(["HEALTHY", "DEGRADED", "WARNING", "CRITICAL"], {
  required_error: "Rule status is required",
  invalid_type_error: "Rule status must be one of: HEALTHY, DEGRADED, WARNING, CRITICAL",
});

export const ConditionOperatorSchema = z.enum(
  ["EqualTo", "NotEqualTo", "LessThan", "GreaterThan", "LessThanOrEqual", "GreaterThanOrEqual"],
  {
    required_error: "Condition operator is required",
    invalid_type_error:
      "Condition operator must be one of: EqualTo, NotEqualTo, LessThan, GreaterThan, LessThanOrEqual, GreaterThanOrEqual",
  },
);

export const ConditionLogicSchema = z.enum(["AND", "OR"], {
  required_error: "Condition logic is required",
  invalid_type_error: "Condition logic must be one of: AND, OR",
});

export const RuleEvaluationSchema = z.enum(["WORST", "FIRST_MATCH"], {
  required_error: "Rule evaluation method is required",
  invalid_type_error: "Rule evaluation method must be one of: WORST, FIRST_MATCH",
});

export const HealthStatusEnum = HealthStatusSchema.enum;
export const RuleStatusEnum = RuleStatusSchema.enum;
export const ConditionOperatorEnum = ConditionOperatorSchema.enum;
export const ConditionLogicEnum = ConditionLogicSchema.enum;
export const RuleEvaluationEnum = RuleEvaluationSchema.enum;

export const ConditionSchema = z.object({
  sensorId: z
    .string({
      required_error: "Sensor ID is required",
      invalid_type_error: "Sensor ID must be a string",
    })
    .min(1, "Sensor ID cannot be empty"),
  fieldId: fieldIdSchema,
  tagValues: z
    .record(
      z.string({
        invalid_type_error: "Tag value must be a string",
      }),
      {
        invalid_type_error: "Tag values must be an object with string values",
      },
    )
    .optional(),
  operator: ConditionOperatorSchema,
  value: z.union(
    [
      z.string({
        invalid_type_error: "Condition value must be a string, number, or boolean",
      }),
      z.number({
        invalid_type_error: "Condition value must be a string, number, or boolean",
      }),
      z.boolean({
        invalid_type_error: "Condition value must be a string, number, or boolean",
      }),
    ],
    {
      required_error: "Condition value is required",
      invalid_type_error: "Condition value must be a string, number, or boolean",
    },
  ),
});

export const HealthRuleSchema = z.object({
  conditions: z
    .array(ConditionSchema, {
      required_error: "Conditions are required",
      invalid_type_error: "Conditions must be an array",
    })
    .min(1, "At least one condition is required"),
  conditionLogic: ConditionLogicSchema.default("AND"),
  status: RuleStatusSchema,
});

export const ScoringCriteriaSchema = z.object({
  sensorId: z
    .string({
      required_error: "Sensor ID is required for scoring criteria",
      invalid_type_error: "Sensor ID must be a string",
    })
    .min(1, "Sensor ID cannot be empty"),
  fieldId: fieldIdSchema,
  tagValues: z
    .record(
      z.string({
        invalid_type_error: "Tag value must be a string",
      }),
      {
        invalid_type_error: "Tag values must be an object with string values",
      },
    )
    .optional(),
  rule: ScoringRuleSchema,
  criteria: z.union(
    [
      z.string({
        invalid_type_error: "Criteria must be a string or number",
      }),
      z.number({
        invalid_type_error: "Criteria must be a string or number",
      }),
    ],
    {
      required_error: "Scoring criteria value is required",
      invalid_type_error: "Criteria must be a string or number",
    },
  ),
  healthValue: z.union(
    [
      z.boolean({
        invalid_type_error: "Health value must be a boolean or number",
      }),
      z.number({
        invalid_type_error: "Health value must be a boolean or number",
      }),
    ],
    {
      required_error: "Health value is required",
      invalid_type_error: "Health value must be a boolean or number",
    },
  ),
});

export const HealthCheckSchema = z.object({
  id: idSchema,
  prettyName: z
    .string({
      required_error: "Health check display name is required",
      invalid_type_error: "Health check display name must be a string",
    })
    .min(1, "Health check display name cannot be empty")
    .max(200, "Health check display name must be 200 characters or less"),
  prettyDesc: requiredDescriptionSchema,
  defaultStatus: HealthStatusSchema.default("UNKNOWN"),
  rules: z
    .array(HealthRuleSchema, {
      required_error: "Rules are required",
      invalid_type_error: "Rules must be an array",
    })
    .min(1, "At least one rule is required"),
  ruleEvaluation: RuleEvaluationSchema.default("WORST"),
  hash: z
    .string({
      invalid_type_error: "Hash must be a string",
    })
    .optional(),
  lastModified: z
    .string({
      invalid_type_error: "Last modified must be a string",
    })
    .datetime("Last modified must be a valid ISO 8601 datetime")
    .optional(),
  created_at: z
    .string({
      invalid_type_error: "Created timestamp must be a string",
    })
    .datetime("Created timestamp must be a valid ISO 8601 datetime")
    .optional(),
  updated_at: z
    .string({
      invalid_type_error: "Updated timestamp must be a string",
    })
    .datetime("Updated timestamp must be a valid ISO 8601 datetime")
    .optional(),
});

// Type exports
export type HealthCheck = z.infer<typeof HealthCheckSchema>;
export type HealthStatus = z.infer<typeof HealthStatusSchema>;
export type RuleStatus = z.infer<typeof RuleStatusSchema>;
export type ConditionOperator = z.infer<typeof ConditionOperatorSchema>;
export type ConditionLogic = z.infer<typeof ConditionLogicSchema>;
export type RuleEvaluation = z.infer<typeof RuleEvaluationSchema>;
export type Condition = z.infer<typeof ConditionSchema>;
export type HealthRule = z.infer<typeof HealthRuleSchema>;
export type HealthCheckType = z.infer<typeof HealthCheckTypeSchema>;
export type ScoringMethod = z.infer<typeof ScoringMethodSchema>;
export type ScoringRule = z.infer<typeof ScoringRuleSchema>;
export type ScoringCriteria = z.infer<typeof ScoringCriteriaSchema>;
