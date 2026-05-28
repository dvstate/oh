import { z } from "zod";

// Alert severity levels
export const AlertSeveritySchema = z.enum(["Info", "Warning", "Critical", "Emergency"]);
export type AlertSeverity = z.infer<typeof AlertSeveritySchema>;

// Alert rule operators for trigger criteria
export const AlertRuleOperatorSchema = z.enum(["LessThan", "GreaterThan", "EqualTo", "NotEqualTo", "AgeOlderThan"]);
export type AlertRuleOperator = z.infer<typeof AlertRuleOperatorSchema>;

// Logical operators for combining trigger criteria
export const LogicalOperatorSchema = z.enum(["AND", "OR"]);
export type LogicalOperator = z.infer<typeof LogicalOperatorSchema>;

// Alert event types from WebSocket
export const AlertEventTypeSchema = z.enum(["ACTIVATED", "DEACTIVATED", "UPDATED"]);
export type AlertEventType = z.infer<typeof AlertEventTypeSchema>;

// Trigger criteria for alert rules
export const AlertTriggerCriteriaSchema = z.object({
  sensorId: z.string().min(1),
  fieldId: z.string().min(1),
  tagValues: z.record(z.string()).optional().default({}),
  rule: AlertRuleOperatorSchema,
  threshold: z.string(),
});
export type AlertTriggerCriteria = z.infer<typeof AlertTriggerCriteriaSchema>;

// Alert rule definition (for mission configuration)
export const AlertRuleSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]+$/, "ID must be alphanumeric with underscores or hyphens"),
  name: z.string().min(1),
  description: z.string().min(1),
  severity: AlertSeveritySchema,
  system: z.string().min(1),
  message: z.string().min(1),
  triggerCriteria: z.array(AlertTriggerCriteriaSchema).min(1),
  logicalOperator: LogicalOperatorSchema.optional().default("OR"),
  activationDelaySeconds: z.number().int().min(0).optional().default(0),
  deactivationDelaySeconds: z.number().int().min(0).optional().default(30),
  cooldownSeconds: z.number().int().min(0).optional().default(60),
});
export type AlertRule = z.infer<typeof AlertRuleSchema>;

// Trigger contributor - shows which sensor data triggered the alert
export const TriggerContributorSchema = z.object({
  sensor_id: z.string(),
  field_id: z.string(),
  value: z.union([z.number(), z.string(), z.boolean()]),
  threshold: z.string(),
  timestamp: z.string(),
});
export type TriggerContributor = z.infer<typeof TriggerContributorSchema>;

// Active alert from API response
export const ActiveAlertSchema = z.object({
  alert_id: z.string(),
  name: z.string(),
  severity: AlertSeveritySchema,
  system: z.string(),
  message: z.string(),
  triggered_at: z.string(),
  last_evaluated_at: z.string(),
  trigger_contributors: z.array(TriggerContributorSchema),
  logical_operator: z.string(),
  manager_id: z.string(),
  user_id: z.string(),
  mission_id: z.string(),
});
export type ActiveAlert = z.infer<typeof ActiveAlertSchema>;

// Active alert with acknowledgment status
export const ActiveAlertWithAckSchema = z.object({
  alert: ActiveAlertSchema,
  acknowledged: z.boolean(),
  acknowledged_at: z.string().nullable(),
});
export type ActiveAlertWithAck = z.infer<typeof ActiveAlertWithAckSchema>;

// API response for getting alerts
export const AlertsResponseSchema = z.object({
  alerts: z.array(ActiveAlertWithAckSchema),
  total_count: z.number(),
  unacknowledged_count: z.number(),
});
export type AlertsResponse = z.infer<typeof AlertsResponseSchema>;

// Acknowledge response
export const AcknowledgeResponseSchema = z.object({
  success: z.boolean(),
  alert_id: z.string(),
  acknowledged_at: z.string(),
});
export type AcknowledgeResponse = z.infer<typeof AcknowledgeResponseSchema>;

// Sensor data in alert events
export const AlertSensorDataSchema = z.object({
  SensorId: z.string(),
  Time: z.string(),
  Tags: z.record(z.string()).optional(),
  Fields: z.record(z.union([z.number(), z.string(), z.boolean()])).optional(),
});
export type AlertSensorData = z.infer<typeof AlertSensorDataSchema>;

// Alert event from WebSocket
export const AlertEventSchema = z.object({
  event_type: AlertEventTypeSchema,
  alert: ActiveAlertSchema,
  timestamp: z.string(),
  sensor_data: AlertSensorDataSchema.nullable(),
});
export type AlertEvent = z.infer<typeof AlertEventSchema>;

// WebSocket message types
export const AlertWebSocketMessageTypeSchema = z.enum([
  "AUTH",
  "CONNECTED",
  "ALERT_EVENT",
  "HEARTBEAT",
  "PING",
  "PONG",
  "ERROR",
]);
export type AlertWebSocketMessageType = z.infer<typeof AlertWebSocketMessageTypeSchema>;

// WebSocket connected message
export const AlertConnectedMessageSchema = z.object({
  type: z.literal("CONNECTED"),
  message: z.string(),
  manager_id: z.string(),
  user_id: z.string(),
});
export type AlertConnectedMessage = z.infer<typeof AlertConnectedMessageSchema>;

// WebSocket alert event message
export const AlertEventMessageSchema = z.object({
  type: z.literal("ALERT_EVENT"),
  timestamp: z.string(),
  event: AlertEventSchema,
});
export type AlertEventMessage = z.infer<typeof AlertEventMessageSchema>;

// WebSocket heartbeat message
export const AlertHeartbeatMessageSchema = z.object({
  type: z.literal("HEARTBEAT"),
  timestamp: z.string(),
});
export type AlertHeartbeatMessage = z.infer<typeof AlertHeartbeatMessageSchema>;

// WebSocket error message
export const AlertErrorMessageSchema = z.object({
  type: z.literal("ERROR"),
  error: z.string(),
  code: z.string(),
});
export type AlertErrorMessage = z.infer<typeof AlertErrorMessageSchema>;

// Alert history query parameters
export const AlertHistoryParamsSchema = z.object({
  start_time: z.string().optional(),
  end_time: z.string().optional(),
  severity: AlertSeveritySchema.optional(),
  system: z.string().optional(),
  limit: z.number().int().min(1).max(1000).optional().default(100),
});
export type AlertHistoryParams = z.infer<typeof AlertHistoryParamsSchema>;

// Alert history event
export const AlertHistoryEventSchema = z.object({
  event_type: AlertEventTypeSchema,
  alert: ActiveAlertSchema,
  timestamp: z.string(),
  sensor_data: AlertSensorDataSchema.nullable(),
});
export type AlertHistoryEvent = z.infer<typeof AlertHistoryEventSchema>;

// Alert history response
export const AlertHistoryResponseSchema = z.object({
  events: z.array(AlertHistoryEventSchema),
  total_count: z.number(),
});
export type AlertHistoryResponse = z.infer<typeof AlertHistoryResponseSchema>;

// Helper constants
export const ALERT_SEVERITY_PRIORITY: Record<AlertSeverity, number> = {
  Info: 0,
  Warning: 1,
  Critical: 2,
  Emergency: 3,
};

export const ALERT_SEVERITY_COLORS: Record<AlertSeverity, { bg: string; text: string; border: string }> = {
  Info: {
    bg: "bg-blue-100 dark:bg-blue-900/30",
    text: "text-blue-800 dark:text-blue-200",
    border: "border-blue-300 dark:border-blue-700",
  },
  Warning: {
    bg: "bg-yellow-100 dark:bg-yellow-900/30",
    text: "text-yellow-800 dark:text-yellow-200",
    border: "border-yellow-300 dark:border-yellow-700",
  },
  Critical: {
    bg: "bg-red-100 dark:bg-red-900/30",
    text: "text-red-800 dark:text-red-200",
    border: "border-red-300 dark:border-red-700",
  },
  Emergency: {
    bg: "bg-red-200 dark:bg-red-900/50",
    text: "text-red-900 dark:text-red-100",
    border: "border-red-500 dark:border-red-600",
  },
};

export const ALERT_SEVERITY_ICONS: Record<AlertSeverity, string> = {
  Info: "FiInfo",
  Warning: "FiAlertTriangle",
  Critical: "FiAlertCircle",
  Emergency: "FiAlertOctagon",
};
