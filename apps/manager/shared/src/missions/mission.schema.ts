import { z } from "zod";
import {
  idSchema,
  requiredNameSchema,
  optionalDescriptionSchema,
  urlSchema,
  portSchema,
  optionalTimestampSchema,
} from "../common/validation.schema.js";
import { PublisherSchema } from "./publisher.schema.js";
import { HealthCheckSchema } from "../health/health-check.schema.js";
import { HealthCheckGroupSchema } from "../health/health-check-group.schema.js";

export const ServerSchema = z.object({
  id: idSchema,
  name: requiredNameSchema,
  url: urlSchema,
  port: portSchema,
  description: optionalDescriptionSchema,
  allowUnauthenticatedPublishers: z.boolean().default(false).optional(),
  publishers: z.array(PublisherSchema).default([]),
  healthChecks: z.array(HealthCheckSchema).default([]),
  healthCheckGroups: z.array(HealthCheckGroupSchema).default([]).optional(),
});

export const DashboardHealthCheckRefSchema = z.object({
  serverId: z.string(),
  healthCheckId: z.string(),
});

export const DashboardSchema = z.object({
  id: idSchema,
  name: requiredNameSchema,
  description: optionalDescriptionSchema,
  healthCheckIds: z.array(DashboardHealthCheckRefSchema).default([]),
});

export const MissionSchema = z.object({
  id: idSchema,
  name: requiredNameSchema,
  description: optionalDescriptionSchema,
  servers: z.array(ServerSchema).default([]),
  dashboards: z.array(DashboardSchema).default([]),
  created_at: optionalTimestampSchema,
  updated_at: optionalTimestampSchema,
});

// Type exports
export type Server = z.infer<typeof ServerSchema>;
export type DashboardHealthCheckRef = z.infer<typeof DashboardHealthCheckRefSchema>;
export type Dashboard = z.infer<typeof DashboardSchema>;
export type Mission = z.infer<typeof MissionSchema>;
export type MissionHealthCheck = z.infer<typeof HealthCheckSchema>;
