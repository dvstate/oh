import { z } from "zod";

/**
 * Mission Activation State Enum
 * Tracks the current state of mission activation/deactivation
 */
export enum MissionActivationState {
  NO_ACTIVE_MISSION = "NO_ACTIVE_MISSION",
  ACTIVATING_MISSION = "ACTIVATING_MISSION",
  ACTIVATED_MISSION = "ACTIVATED_MISSION",
  DEACTIVATING_MISSION = "DEACTIVATING_MISSION",
}

export const ActiveMissionSchema = z.object({
  missionId: z
    .string({
      required_error: "Mission ID is required",
      invalid_type_error: "Mission ID must be a string",
    })
    .min(1, "Mission ID cannot be empty")
    .nullable(),
  activatedAt: z
    .string({
      required_error: "Activated at is required",
      invalid_type_error: "Activated at must be a string",
    })
    .datetime("Activated at must be a valid ISO 8601 datetime")
    .nullable(),
  state: z.nativeEnum(MissionActivationState, {
    required_error: "State is required",
    invalid_type_error: "State must be a valid MissionActivationState",
  }),
  lastStateUpdate: z
    .string({
      required_error: "Last state update is required",
      invalid_type_error: "Last state update must be a string",
    })
    .datetime("Last state update must be a valid ISO 8601 datetime"),
});

export const SetActiveMissionRequestSchema = z.object({
  missionId: z
    .string({
      required_error: "Mission ID is required",
      invalid_type_error: "Mission ID must be a string",
    })
    .min(1, "Mission ID cannot be empty"),
});

export const UpdateStateRequestSchema = z.object({
  state: z.nativeEnum(MissionActivationState, {
    required_error: "State is required",
    invalid_type_error: "State must be a valid MissionActivationState",
  }),
});

export const UpdateStateResponseSchema = z.object({
  success: z.boolean(),
  state: z.nativeEnum(MissionActivationState),
  lastStateUpdate: z.string().datetime(),
  message: z.string(),
});

export const ActiveMissionResponseSchema = z.object({
  success: z.boolean(),
  activeMission: ActiveMissionSchema.nullable(),
  activatedAt: z.string().datetime().optional().nullable(),
  deactivatedAt: z.string().datetime().optional().nullable(),
  state: z.nativeEnum(MissionActivationState).optional(),
  lastStateUpdate: z.string().datetime().optional(),
  message: z.string().optional(),
});

// Type exports
export type ActiveMission = z.infer<typeof ActiveMissionSchema>;
export type SetActiveMissionRequest = z.infer<typeof SetActiveMissionRequestSchema>;
export type UpdateStateRequest = z.infer<typeof UpdateStateRequestSchema>;
export type UpdateStateResponse = z.infer<typeof UpdateStateResponseSchema>;
export type ActiveMissionResponse = z.infer<typeof ActiveMissionResponseSchema>;
