import { z } from "zod";
import {
  idSchema,
  requiredNameSchema,
  optionalDescriptionSchema,
  optionalTimestampSchema,
} from "../common/validation.schema.js";

export const HealthCheckGroupSchema = z.object({
  id: idSchema,
  name: requiredNameSchema,
  description: optionalDescriptionSchema,
  parentId: z
    .string({
      invalid_type_error: "Parent ID must be a string",
    })
    .nullable()
    .optional(),
  childIds: z
    .array(
      z.string({
        invalid_type_error: "Child ID must be a string",
      }),
      {
        required_error: "Child IDs list is required",
        invalid_type_error: "Child IDs must be an array",
      },
    )
    .default([]),
  healthCheckIds: z
    .array(
      z.string({
        invalid_type_error: "Health check ID must be a string",
      }),
      {
        required_error: "Health check IDs list is required",
        invalid_type_error: "Health check IDs must be an array",
      },
    )
    .default([]),
  order: z
    .number({
      invalid_type_error: "Order must be a number",
    })
    .optional(),
  created_at: optionalTimestampSchema,
  updated_at: optionalTimestampSchema,
  isVirtual: z
    .boolean({
      invalid_type_error: "isVirtual must be a boolean",
    })
    .optional(),
});

// Request/Response schemas for API operations
export const CreateHealthCheckGroupSchema = z.object({
  name: requiredNameSchema,
  description: optionalDescriptionSchema,
  parentId: z
    .string({
      invalid_type_error: "Parent ID must be a string",
    })
    .optional(),
});

export const UpdateHealthCheckGroupSchema = z.object({
  name: requiredNameSchema.optional(),
  description: optionalDescriptionSchema,
  parentId: z
    .string({
      invalid_type_error: "Parent ID must be a string",
    })
    .nullable()
    .optional(),
});

export const HealthCheckGroupAssignmentSchema = z.object({
  groupId: z
    .string({
      required_error: "Group ID is required",
      invalid_type_error: "Group ID must be a string",
    })
    .min(1, "Group ID cannot be empty"),
  healthCheckId: z
    .string({
      required_error: "Health check ID is required",
      invalid_type_error: "Health check ID must be a string",
    })
    .min(1, "Health check ID cannot be empty"),
});

// Type exports
export type HealthCheckGroup = z.infer<typeof HealthCheckGroupSchema>;
export type CreateHealthCheckGroupRequest = z.infer<typeof CreateHealthCheckGroupSchema>;
export type UpdateHealthCheckGroupRequest = z.infer<typeof UpdateHealthCheckGroupSchema>;
export type HealthCheckGroupAssignmentRequest = z.infer<typeof HealthCheckGroupAssignmentSchema>;
