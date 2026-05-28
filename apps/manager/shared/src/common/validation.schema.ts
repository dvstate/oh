import { z } from "zod";

// Base ID patterns
export const idSchema = z
  .string({
    required_error: "ID is required",
    invalid_type_error: "ID must be a string",
  })
  .min(1, "ID cannot be empty")
  .max(100, "ID must be 100 characters or less")
  .regex(/^[a-z0-9_.-]+$/, "ID must contain only lowercase letters, numbers, underscores, hyphens, and dots");

export const mixedCaseIdSchema = z
  .string({
    required_error: "ID is required",
    invalid_type_error: "ID must be a string",
  })
  .min(1, "ID cannot be empty")
  .max(100, "ID must be 100 characters or less")
  .regex(/^[a-zA-Z0-9_.-]+$/, "ID must contain only letters, numbers, underscores, hyphens, and dots");

// Field ID schema - allows slashes for file paths (e.g., disk_space_total_/boot/efi)
export const fieldIdSchema = z
  .string({
    required_error: "Field ID is required",
    invalid_type_error: "Field ID must be a string",
  })
  .min(1, "Field ID cannot be empty")
  .max(200, "Field ID must be 200 characters or less")
  .regex(/^[a-zA-Z0-9_/-]+$/, "Field ID must contain only letters, numbers, underscores, hyphens, and slashes");

// Name and description patterns
export const requiredNameSchema = z
  .string({
    required_error: "Name is required",
    invalid_type_error: "Name must be a string",
  })
  .min(1, "Name cannot be empty")
  .max(200, "Name must be 200 characters or less");

export const optionalNameSchema = z
  .string({
    invalid_type_error: "Name must be a string",
  })
  .min(1, "Name cannot be empty")
  .max(200, "Name must be 200 characters or less")
  .optional();

export const requiredDescriptionSchema = z
  .string({
    required_error: "Description is required",
    invalid_type_error: "Description must be a string",
  })
  .min(1, "Description cannot be empty")
  .max(1000, "Description must be 1000 characters or less");

export const optionalDescriptionSchema = z
  .string({
    invalid_type_error: "Description must be a string",
  })
  .max(1000, "Description must be 1000 characters or less")
  .optional();

// Timestamps
export const timestampSchema = z
  .string({
    required_error: "Timestamp is required",
    invalid_type_error: "Timestamp must be a string",
  })
  .datetime("Timestamp must be a valid ISO 8601 datetime");

export const optionalTimestampSchema = z
  .string({
    invalid_type_error: "Timestamp must be a string",
  })
  .datetime("Timestamp must be a valid ISO 8601 datetime")
  .optional();

// Common field types
export const urlSchema = z
  .string({
    required_error: "URL is required",
    invalid_type_error: "URL must be a string",
  })
  .url("URL must be a valid URL (e.g., https://example.com)");

export const portSchema = z
  .number({
    required_error: "Port is required",
    invalid_type_error: "Port must be a number",
  })
  .int("Port must be an integer")
  .min(1, "Port must be between 1 and 65535")
  .max(65535, "Port must be between 1 and 65535");

export const emailSchema = z
  .string({
    required_error: "Email is required",
    invalid_type_error: "Email must be a string",
  })
  .email("Email must be a valid email address");
