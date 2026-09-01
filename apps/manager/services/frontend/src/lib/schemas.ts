import { z } from "zod";

// Import shared schemas
import {
  // Common schemas
  ApiResponseSchema,
  PaginatedResponseSchema,

  // Auth schemas
  UserSchema,
  LoginSchema,
  RegisterSchema,
  UserGroupSchema,

  // Mission schemas
  MissionSchema,
  ServerSchema,
  PublisherSchema,
  SensorSchema,
  FieldSchema,
  TagSchema,
  DashboardSchema,

  // Health schemas
  HealthCheckSchema,
  HealthCheckGroupSchema,
  HealthStatusSchema as SharedHealthStatusSchema,
  RuleStatusSchema,
  ConditionOperatorSchema,
  ConditionSchema,
  MeasurementTypeSchema,
  RateUnitSchema,
  ConditionMeasurementSchema,
  ConditionLogicSchema,
  HealthRuleSchema,
  RuleEvaluationSchema,
} from "@odyssey/shared";

// Re-export shared schemas
export {
  // Common schemas
  ApiResponseSchema,
  PaginatedResponseSchema,

  // Auth schemas
  UserSchema,
  LoginSchema,
  RegisterSchema,
  UserGroupSchema,

  // Mission schemas
  MissionSchema,
  ServerSchema,
  PublisherSchema,
  SensorSchema,
  FieldSchema,
  TagSchema,
  DashboardSchema,

  // Health schemas
  HealthCheckSchema,
  HealthCheckGroupSchema,
  SharedHealthStatusSchema,
  RuleStatusSchema,
  ConditionOperatorSchema,
  ConditionSchema,
  MeasurementTypeSchema,
  RateUnitSchema,
  ConditionMeasurementSchema,
  ConditionLogicSchema,
  HealthRuleSchema,
  RuleEvaluationSchema,
};

// Health monitoring schemas (frontend-specific)
export const HealthStatusSchema = z.enum(["healthy", "warning", "critical", "unknown"]);

export const HealthDataSchema: z.ZodType<any> = z.lazy(() =>
  z.object({
    id: z.string(),
    name: z.string(),
    status: HealthStatusSchema,
    message: z.string().optional(),
    timestamp: z.string(),
    value: z.union([z.string(), z.number()]).optional(),
    unit: z.string().optional(),
    children: z.array(HealthDataSchema).optional(),
    metadata: z.record(z.any()).optional(),
  }),
);

export const HealthServerSchema = z.object({
  id: z.string(),
  name: z.string(),
  url: z.string().url(),
  status: HealthStatusSchema,
  lastUpdated: z.string(),
  data: z.array(HealthDataSchema),
});

// Navigation schemas (frontend-specific)
export const MenuItemTypeSchema = z.enum(["text", "button", "separator"]);

export const MenuItemSchema: z.ZodType<any> = z.lazy(() =>
  z.object({
    id: z.string(),
    type: MenuItemTypeSchema,
    icon: z.string().optional(),
    label: z.string().optional(),
    description: z.string().optional(),
    url: z.string().optional(),
    children: z.array(MenuItemSchema).optional(),
  }),
);

export const NavigationConfigSchema = z.object({
  items: z.array(MenuItemSchema),
});

// Theme schema (frontend-specific)
export const ThemeSchema = z.enum(["light", "dark"]);

// API error schema (frontend-specific)
export const ApiErrorSchema = z.object({
  message: z.string(),
  code: z.string().optional(),
  details: z.any().optional(),
});

// Form schemas
export const FormFieldSchema = z.object({
  name: z.string(),
  label: z.string(),
  type: z.enum(["text", "email", "password", "select", "checkbox", "textarea"]),
  required: z.boolean().optional(),
  placeholder: z.string().optional(),
  options: z
    .array(
      z.object({
        value: z.string(),
        label: z.string(),
      }),
    )
    .optional(),
  validation: z.any().optional(),
});

// State schemas
export const AppStateSchema = z.object({
  theme: ThemeSchema,
  isLoading: z.boolean(),
  error: z.string().nullable(),
});

export const HealthStateSchema = z.object({
  servers: z.array(HealthServerSchema),
  selectedServer: z.string().nullable(),
  refreshInterval: z.number(),
  lastRefresh: z.string().nullable(),
});

export const NavigationStateSchema = z.object({
  isMobileMenuOpen: z.boolean(),
  activeMenuItem: z.string().nullable(),
});

// Table schemas
export const TableColumnSchema = z.object({
  key: z.string(),
  label: z.string(),
  sortable: z.boolean().optional(),
  width: z.string().optional(),
  align: z.enum(["left", "center", "right"]).optional(),
});

export const TableRowSchema: z.ZodType<any> = z.lazy(() =>
  z.object({
    id: z.string(),
    data: z.record(z.any()),
    children: z.array(TableRowSchema).optional(),
    expanded: z.boolean().optional(),
  }),
);

// Configuration validation schemas
export const StageSchema = z.enum(["development", "testing", "staging", "production"]);

export const ConfigSchema = z.object({
  app: z.object({
    name: z.string(),
    version: z.string(),
    description: z.string(),
  }),
  stage: StageSchema,
  isDevelopment: z.boolean(),
  isTesting: z.boolean(),
  isStaging: z.boolean(),
  isProduction: z.boolean(),
  api: z.object({
    timeout: z.number(),
    retryAttempts: z.number(),
    retryDelay: z.number(),
  }),
  ui: z.object({
    defaultTheme: ThemeSchema,
    animationDuration: z.number(),
    tablePageSize: z.number(),
    maxNestingLevels: z.number(),
  }),
  health: z.object({
    refreshInterval: z.number(),
    statusColors: z.object({
      healthy: z.string(),
      warning: z.string(),
      critical: z.string(),
    }),
  }),
});

// Settings schemas
export const OdysseyServerSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]+$/, "Server ID must contain only letters, numbers, underscores, and hyphens"),
  name: z.string(),
  url: z.string().url(),
  port: z.number().min(1).max(65535),
  enabled: z.boolean(),
  lastChecked: z.string().optional(),
  status: HealthStatusSchema.optional(),
});

export const GeneralSettingsSchema = z.object({
  refreshInterval: z.number().min(1000).max(3600000), // 1 second to 1 hour
  autoRefresh: z.boolean(),
});

export const AppSettingsSchema = z.object({
  general: GeneralSettingsSchema,
  servers: z.array(OdysseyServerSchema),
  healthChecks: z.array(HealthCheckSchema),
  healthCheckGroups: z.array(HealthCheckGroupSchema),
});

export const SettingsStateSchema = z.object({
  activeSection: z.string(),
  isLoading: z.boolean(),
  hasUnsavedChanges: z.boolean(),
  settings: AppSettingsSchema,
});

// Utility validation functions
export const validateHealthData = (data: unknown) => {
  return HealthDataSchema.safeParse(data);
};

export const validateHealthServer = (server: unknown) => {
  return HealthServerSchema.safeParse(server);
};

export const validateNavigationConfig = (config: unknown) => {
  return NavigationConfigSchema.safeParse(config);
};

export const validateApiResponse = (response: unknown) => {
  return ApiResponseSchema.safeParse(response);
};

export const validateOdysseyServer = (server: unknown) => {
  return OdysseyServerSchema.safeParse(server);
};

export const validateAppSettings = (settings: unknown) => {
  return AppSettingsSchema.safeParse(settings);
};

export const validateHealthCheck = (healthCheck: unknown) => {
  return HealthCheckSchema.safeParse(healthCheck);
};

export const validateCondition = (condition: unknown) => {
  return ConditionSchema.safeParse(condition);
};

export const validateHealthCheckGroup = (group: unknown) => {
  return HealthCheckGroupSchema.safeParse(group);
};
