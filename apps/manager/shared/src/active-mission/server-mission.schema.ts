import { z } from "zod";
import { PublisherSchema } from "../missions/publisher.schema.js";
import { HealthCheckSchema } from "../health/health-check.schema.js";
import {
  idSchema,
  requiredNameSchema,
  optionalDescriptionSchema,
  optionalTimestampSchema,
} from "../common/validation.schema.js";

export const ServerMissionSchema = z.object({
  // Core Mission Information (from original Mission)
  id: idSchema,
  name: requiredNameSchema,
  description: optionalDescriptionSchema,
  updated_at: optionalTimestampSchema,

  // Server-Specific Configuration (filtered for this server only)
  healthChecks: z.array(HealthCheckSchema).default([]),
  publishers: z.array(PublisherSchema).default([]),
});

// Type export
export type ServerMission = z.infer<typeof ServerMissionSchema>;
