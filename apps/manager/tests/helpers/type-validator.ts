/**
 * Type-safe integration testing framework
 * Provides runtime type validation using shared Zod schemas
 */

import { z } from "zod";
import {
  UserSchema,
  MissionSchema,
  ServerSchema,
  PublisherSchema,
  SensorSchema,
  FieldSchema,
  TagSchema,
  HealthCheckSchema,
  HealthCheckGroupSchema,
  ApiResponseSchema,
  PaginatedResponseSchema,
  ActiveMissionResponseSchema,
} from "../../shared/schemas/index";

// Type registry for runtime validation
export type ValidatableType =
  | "User"
  | "User[]"
  | "Mission"
  | "Mission[]"
  | "Server"
  | "Server[]"
  | "Publisher"
  | "Publisher[]"
  | "Sensor"
  | "Sensor[]"
  | "Field"
  | "Field[]"
  | "Tag"
  | "Tag[]"
  | "HealthCheck"
  | "HealthCheck[]"
  | "HealthCheckGroup"
  | "HealthCheckGroup[]"
  | "ApiResponse"
  | "PaginatedResponse"
  | "ActiveMissionResponse";

/**
 * Main validation function using Zod schemas
 */
export function validateType(data: any, expectedType: ValidatableType): boolean {
  try {
    switch (expectedType) {
      case "User":
        return UserSchema.safeParse(data).success;
      case "User[]":
        return z.array(UserSchema).safeParse(data).success;
      case "Mission":
        return MissionSchema.safeParse(data).success;
      case "Mission[]":
        return z.array(MissionSchema).safeParse(data).success;
      case "Server":
        return ServerSchema.safeParse(data).success;
      case "Server[]":
        return z.array(ServerSchema).safeParse(data).success;
      case "Publisher":
        return PublisherSchema.safeParse(data).success;
      case "Publisher[]":
        return z.array(PublisherSchema).safeParse(data).success;
      case "Sensor":
        return SensorSchema.safeParse(data).success;
      case "Sensor[]":
        return z.array(SensorSchema).safeParse(data).success;
      case "Field":
        return FieldSchema.safeParse(data).success;
      case "Field[]":
        return z.array(FieldSchema).safeParse(data).success;
      case "Tag":
        return TagSchema.safeParse(data).success;
      case "Tag[]":
        return z.array(TagSchema).safeParse(data).success;
      case "HealthCheck":
        return HealthCheckSchema.safeParse(data).success;
      case "HealthCheck[]":
        return z.array(HealthCheckSchema).safeParse(data).success;
      case "HealthCheckGroup":
        return HealthCheckGroupSchema.safeParse(data).success;
      case "HealthCheckGroup[]":
        return z.array(HealthCheckGroupSchema).safeParse(data).success;
      case "ApiResponse":
        return ApiResponseSchema.safeParse(data).success;
      case "PaginatedResponse":
        return PaginatedResponseSchema.safeParse(data).success;
      case "ActiveMissionResponse":
        return ActiveMissionResponseSchema.safeParse(data).success;
      default:
        throw new Error(`Unknown type: ${expectedType}`);
    }
  } catch (error) {
    return false;
  }
}

/**
 * Get detailed validation error message using Zod
 */
export function getValidationError(data: any, expectedType: ValidatableType): string {
  try {
    let result: z.SafeParseReturnType<any, any>;

    switch (expectedType) {
      case "User":
        result = UserSchema.safeParse(data);
        break;
      case "User[]":
        result = z.array(UserSchema).safeParse(data);
        break;
      case "Mission":
        result = MissionSchema.safeParse(data);
        break;
      case "Mission[]":
        result = z.array(MissionSchema).safeParse(data);
        break;
      case "Server":
        result = ServerSchema.safeParse(data);
        break;
      case "Server[]":
        result = z.array(ServerSchema).safeParse(data);
        break;
      case "Publisher":
        result = PublisherSchema.safeParse(data);
        break;
      case "Publisher[]":
        result = z.array(PublisherSchema).safeParse(data);
        break;
      case "Sensor":
        result = SensorSchema.safeParse(data);
        break;
      case "Sensor[]":
        result = z.array(SensorSchema).safeParse(data);
        break;
      case "Field":
        result = FieldSchema.safeParse(data);
        break;
      case "Field[]":
        result = z.array(FieldSchema).safeParse(data);
        break;
      case "Tag":
        result = TagSchema.safeParse(data);
        break;
      case "Tag[]":
        result = z.array(TagSchema).safeParse(data);
        break;
      case "HealthCheck":
        result = HealthCheckSchema.safeParse(data);
        break;
      case "HealthCheck[]":
        result = z.array(HealthCheckSchema).safeParse(data);
        break;
      case "HealthCheckGroup":
        result = HealthCheckGroupSchema.safeParse(data);
        break;
      case "HealthCheckGroup[]":
        result = z.array(HealthCheckGroupSchema).safeParse(data);
        break;
      case "ApiResponse":
        result = ApiResponseSchema.safeParse(data);
        break;
      case "PaginatedResponse":
        result = PaginatedResponseSchema.safeParse(data);
        break;
      case "ActiveMissionResponse":
        result = ActiveMissionResponseSchema.safeParse(data);
        break;
      default:
        return `Unknown type: ${expectedType}`;
    }

    if (result.success) {
      return "No validation errors";
    }

    // Format Zod errors
    const errors = result.error.errors.map((err) => `${err.path.join(".")}: ${err.message}`).join(", ");

    return `Type validation failed for ${expectedType}: ${errors}`;
  } catch (error) {
    return `Validation error: ${error instanceof Error ? error.message : "Unknown error"}`;
  }
}
