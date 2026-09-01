import { z } from "zod";
import { idSchema, fieldIdSchema, requiredDescriptionSchema } from "../common/validation.schema.js";

// =============================================================================
// HEALTH STATUS ENUM
// =============================================================================

/**
 * The 5-level health status enum representing all possible health states.
 * Used in API responses and health check results.
 */
export const HealthStatusSchema = z.enum(["HEALTHY", "DEGRADED", "WARNING", "CRITICAL", "UNKNOWN"], {
  required_error: "Health status is required",
  invalid_type_error: "Health status must be one of: HEALTHY, DEGRADED, WARNING, CRITICAL, UNKNOWN",
});

/**
 * Deterministic status values for rule definitions.
 * UNKNOWN is excluded as it represents indeterminate states derived from data availability.
 */
export const RuleStatusSchema = z.enum(["HEALTHY", "DEGRADED", "WARNING", "CRITICAL"], {
  required_error: "Rule status is required",
  invalid_type_error: "Rule status must be one of: HEALTHY, DEGRADED, WARNING, CRITICAL",
});

// Export enum values for easy access with dot notation
export const HealthStatusEnum = HealthStatusSchema.enum;
export const RuleStatusEnum = RuleStatusSchema.enum;

/**
 * Priority mapping for health statuses (higher = more severe)
 * Used to determine "worst" status when multiple rules match.
 */
export const HEALTH_STATUS_PRIORITY: Record<z.infer<typeof HealthStatusSchema>, number> = {
  UNKNOWN: 0, // Indeterminate - treated as lowest for sorting
  HEALTHY: 1,
  DEGRADED: 2,
  WARNING: 3,
  CRITICAL: 4, // Most severe
};

/**
 * Color mappings for health status display
 */
export const HEALTH_STATUS_COLORS: Record<
  z.infer<typeof HealthStatusSchema>,
  { bg: string; text: string; border: string; icon: string }
> = {
  HEALTHY: {
    bg: "bg-green-100 dark:bg-green-900/30",
    text: "text-green-800 dark:text-green-200",
    border: "border-green-300 dark:border-green-700",
    icon: "text-green-500 dark:text-green-400",
  },
  DEGRADED: {
    bg: "bg-yellow-100 dark:bg-yellow-900/30",
    text: "text-yellow-800 dark:text-yellow-200",
    border: "border-yellow-300 dark:border-yellow-700",
    icon: "text-yellow-500 dark:text-yellow-400",
  },
  WARNING: {
    bg: "bg-orange-100 dark:bg-orange-900/30",
    text: "text-orange-800 dark:text-orange-200",
    border: "border-orange-300 dark:border-orange-700",
    icon: "text-orange-500 dark:text-orange-400",
  },
  CRITICAL: {
    bg: "bg-red-100 dark:bg-red-900/30",
    text: "text-red-800 dark:text-red-200",
    border: "border-red-300 dark:border-red-700",
    icon: "text-red-500 dark:text-red-400",
  },
  UNKNOWN: {
    bg: "bg-gray-100 dark:bg-gray-800/50",
    text: "text-gray-800 dark:text-gray-200",
    border: "border-gray-300 dark:border-gray-600",
    icon: "text-gray-500 dark:text-gray-400",
  },
};

/**
 * Icon names (react-icons) for each health status
 */
export const HEALTH_STATUS_ICONS: Record<z.infer<typeof HealthStatusSchema>, string> = {
  HEALTHY: "FiCheckCircle",
  DEGRADED: "FiAlertTriangle",
  WARNING: "FiAlertTriangle",
  CRITICAL: "FiXCircle",
  UNKNOWN: "FiHelpCircle",
};

// =============================================================================
// CONDITION SCHEMA (Individual sensor field evaluation)
// =============================================================================

/**
 * Comparison operators for condition evaluation
 */
export const ConditionOperatorSchema = z.enum(
  ["EqualTo", "NotEqualTo", "LessThan", "GreaterThan", "LessThanOrEqual", "GreaterThanOrEqual"],
  {
    required_error: "Condition operator is required",
    invalid_type_error:
      "Operator must be one of: EqualTo, NotEqualTo, LessThan, GreaterThan, LessThanOrEqual, GreaterThanOrEqual",
  },
);

export const ConditionOperatorEnum = ConditionOperatorSchema.enum;

/**
 * Measurement types that can derive a comparison value from recent sensor history.
 * Omitted measurement configuration means "use the latest value".
 */
export const MeasurementTypeSchema = z.enum(["ROLLING_AVERAGE", "RATE_OF_CHANGE", "MIN", "MAX", "DELTA", "COUNT"], {
  required_error: "Measurement type is required",
  invalid_type_error: "Measurement type must be one of: ROLLING_AVERAGE, RATE_OF_CHANGE, MIN, MAX, DELTA, COUNT",
});

export const MeasurementTypeEnum = MeasurementTypeSchema.enum;

/**
 * Unit used when normalizing rate-of-change measurements.
 */
export const RateUnitSchema = z.enum(["PER_SECOND", "PER_MINUTE", "PER_HOUR"], {
  invalid_type_error: "Rate unit must be PER_SECOND, PER_MINUTE, or PER_HOUR",
});

export const RateUnitEnum = RateUnitSchema.enum;

export const ConditionMeasurementSchema = z.object({
  type: MeasurementTypeSchema,
  windowSeconds: z
    .number({
      required_error: "Measurement window is required",
      invalid_type_error: "Measurement window must be a number of seconds",
    })
    .int("Measurement window must be a whole number of seconds")
    .min(1, "Measurement window must be at least 1 second"),
  rateUnit: RateUnitSchema.optional(),
});

/**
 * A single condition that evaluates a sensor field against a value.
 */
export const ConditionSchema = z.object({
  sensorId: z
    .string({
      required_error: "Sensor ID is required",
      invalid_type_error: "Sensor ID must be a string",
    })
    .min(1, "Sensor ID cannot be empty"),

  fieldId: fieldIdSchema,

  tagValues: z
    .record(z.string(), {
      invalid_type_error: "Tag values must be an object with string values",
    })
    .optional(),

  measurement: ConditionMeasurementSchema.optional(),

  operator: ConditionOperatorSchema,

  value: z.union([z.string(), z.number(), z.boolean()], {
    required_error: "Condition value is required",
    invalid_type_error: "Condition value must be a string, number, or boolean",
  }),
});

// =============================================================================
// HEALTH RULE SCHEMA (Maps conditions to a health status)
// =============================================================================

/**
 * Logic for combining multiple conditions within a rule
 */
export const ConditionLogicSchema = z.enum(["AND", "OR"], {
  invalid_type_error: "Condition logic must be AND or OR",
});

export const ConditionLogicEnum = ConditionLogicSchema.enum;

/**
 * A health rule that maps one or more conditions to a health status.
 * When all conditions match (AND) or any condition matches (OR), the rule's status is applied.
 */
export const HealthRuleSchema = z.object({
  conditions: z
    .array(ConditionSchema, {
      required_error: "At least one condition is required",
      invalid_type_error: "Conditions must be an array",
    })
    .min(1, "At least one condition is required"),

  conditionLogic: ConditionLogicSchema.default("AND"),

  status: RuleStatusSchema,
});

// =============================================================================
// RULE EVALUATION MODE
// =============================================================================

/**
 * How to determine the final status from multiple rules:
 * - WORST: Evaluate all rules, return the most severe matching status
 * - FIRST_MATCH: Evaluate rules in order, return status of first match
 */
export const RuleEvaluationSchema = z.enum(["WORST", "FIRST_MATCH"], {
  invalid_type_error: "Rule evaluation must be WORST or FIRST_MATCH",
});

export const RuleEvaluationEnum = RuleEvaluationSchema.enum;

// =============================================================================
// HEALTH CHECK DEFINITION SCHEMA (Mission Config)
// =============================================================================

/**
 * Complete health check definition as stored in mission configuration.
 */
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
      required_error: "At least one rule is required",
      invalid_type_error: "Rules must be an array",
    })
    .min(1, "At least one rule is required"),

  ruleEvaluation: RuleEvaluationSchema.default("WORST"),

  // Metadata fields (managed by system)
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
});

// =============================================================================
// HEALTH CHECK RESULT SCHEMAS (API Response)
// =============================================================================

/**
 * Details of a single condition evaluation, including the actual sensor value.
 */
export const ConditionResultSchema = z.object({
  sensorId: z.string(),
  fieldId: z.string(),
  tagValues: z.record(z.string()).optional(),

  // The actual sensor value used in evaluation
  actualValue: z.union([z.string(), z.number(), z.boolean()]).nullable(),
  valueTimestamp: z.string().nullable(),

  // Metadata for measured/computed condition values
  measurementType: MeasurementTypeSchema.nullish(),
  measurementWindowSeconds: z.number().int().positive().nullish(),
  measurementRateUnit: RateUnitSchema.nullish(),
  sampleCount: z.number().int().nonnegative().nullish(),
  windowStart: z.string().nullish(),
  windowEnd: z.string().nullish(),

  // The condition that was applied
  operator: ConditionOperatorSchema,
  expectedValue: z.union([z.string(), z.number(), z.boolean()]),

  // Result of this condition
  passed: z.boolean(),
});

/**
 * Details of a single rule evaluation
 */
export const RuleResultSchema = z.object({
  conditionResults: z.array(ConditionResultSchema),
  conditionLogic: ConditionLogicSchema,
  ruleMatched: z.boolean(),
  resultStatus: RuleStatusSchema,
});

/**
 * Complete health check result as returned by the API.
 * Includes the computed status and detailed breakdown for drill-down.
 */
export const HealthCheckResultSchema = z.object({
  healthCheckId: z.string(),
  prettyName: z.string(),
  prettyDesc: z.string(),

  // The final computed status
  status: HealthStatusSchema,

  // Timestamps
  scoredAt: z.string(),
  sensorDataTimestamp: z.string().nullable(),

  // Detailed breakdown of rule evaluation
  ruleResults: z.array(RuleResultSchema),

  // The evaluation mode used
  ruleEvaluation: RuleEvaluationSchema,
});

/**
 * Response from the health check data endpoint
 */
export const HealthCheckDataResponseSchema = z.object({
  managerId: z.string(),
  userId: z.string(),
  missionId: z.string(),
  healthChecks: z.array(HealthCheckResultSchema),
  timestamp: z.string(),
});

// =============================================================================
// TYPE EXPORTS
// =============================================================================

export type HealthStatus = z.infer<typeof HealthStatusSchema>;
export type RuleStatus = z.infer<typeof RuleStatusSchema>;
export type ConditionOperator = z.infer<typeof ConditionOperatorSchema>;
export type MeasurementType = z.infer<typeof MeasurementTypeSchema>;
export type RateUnit = z.infer<typeof RateUnitSchema>;
export type ConditionMeasurement = z.infer<typeof ConditionMeasurementSchema>;
export type Condition = z.infer<typeof ConditionSchema>;
export type ConditionLogic = z.infer<typeof ConditionLogicSchema>;
export type HealthRule = z.infer<typeof HealthRuleSchema>;
export type RuleEvaluation = z.infer<typeof RuleEvaluationSchema>;
export type HealthCheck = z.infer<typeof HealthCheckSchema>;

export type ConditionResult = z.infer<typeof ConditionResultSchema>;
export type RuleResult = z.infer<typeof RuleResultSchema>;
export type HealthCheckResult = z.infer<typeof HealthCheckResultSchema>;
export type HealthCheckDataResponse = z.infer<typeof HealthCheckDataResponseSchema>;

// =============================================================================
// DEPRECATED - Kept for reference during migration, will be removed
// =============================================================================

/** @deprecated Use HealthStatusSchema instead */
export const HealthCheckTypeSchema = z.enum(["BOOL", "PERCENT", "SCORE"]);
/** @deprecated No longer used - all health checks are rule-based */
export const ScoringMethodSchema = z.enum(["RULE_BASED", "AS_REPORTED"]);
/** @deprecated Use ConditionOperatorSchema instead */
export const ScoringRuleSchema = z.enum(["EqualTo", "LessThan", "GreaterThan", "AgeOlderThan"]);

/** @deprecated Use Condition and HealthRule schemas instead */
export const ScoringCriteriaSchema = z.object({
  sensorId: z.string().min(1),
  fieldId: fieldIdSchema,
  tagValues: z.record(z.string()).optional(),
  rule: ScoringRuleSchema,
  criteria: z.union([z.string(), z.number()]),
  healthValue: z.union([z.boolean(), z.number()]),
});

// Deprecated type exports
/** @deprecated */
export type HealthCheckType = z.infer<typeof HealthCheckTypeSchema>;
/** @deprecated */
export type ScoringMethod = z.infer<typeof ScoringMethodSchema>;
/** @deprecated */
export type ScoringRule = z.infer<typeof ScoringRuleSchema>;
/** @deprecated */
export type ScoringCriteria = z.infer<typeof ScoringCriteriaSchema>;
