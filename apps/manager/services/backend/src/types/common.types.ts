import { Request as ExpressRequest } from "express";
import { JWTPayload } from "@odyssey/shared";

/**
 * Common/shared type definitions for the Odyssey Health Manager backend
 */

// Backend-specific types
export interface AuthenticatedRequest extends ExpressRequest {
  user?: JWTPayload;
}

// API Response types
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string | ValidationErrorDetails;
}

// Enhanced validation error structure
export interface ValidationErrorDetails {
  type: "validation_error";
  fields: Record<string, string>;
  count: number;
  details: Array<{
    message: string;
    path: (string | number)[];
    type: string;
    field: string;
  }>;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// Redis key patterns
export const RedisKeys = {
  USER: (username: string) => `user:${username}`,
  MISSION: (userId: string, missionId: string) => `mission:${userId}:${missionId}`,
  USER_MISSIONS: (userId: string) => `user:${userId}:missions`,
  HEALTH_CHECK: (id: string) => `health-check:${id}`,
  HEALTH_CHECK_GROUP: (id: string) => `health-check-group:${id}`,
  USER_SETTINGS: (userId: string) => `user:${userId}:settings`,
  ALL_USERS: "users:all",
  ALL_HEALTH_CHECKS: "health-checks:all",
  ALL_HEALTH_CHECK_GROUPS: "health-check-groups:all",
} as const;

// Error types
export class AppError extends Error {
  constructor(
    public statusCode: number,
    public message: string,
    public isOperational = true,
  ) {
    super(message);
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(400, message);
    Object.setPrototypeOf(this, ValidationError.prototype);
  }
}

export class AuthenticationError extends AppError {
  constructor(message = "Authentication failed") {
    super(401, message);
    Object.setPrototypeOf(this, AuthenticationError.prototype);
  }
}

export class AuthorizationError extends AppError {
  constructor(message = "Insufficient permissions") {
    super(403, message);
    Object.setPrototypeOf(this, AuthorizationError.prototype);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string) {
    super(404, `${resource} not found`);
    Object.setPrototypeOf(this, NotFoundError.prototype);
  }
}
