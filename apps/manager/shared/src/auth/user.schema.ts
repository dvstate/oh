import { z } from "zod";
import { optionalTimestampSchema } from "../common/validation.schema.js";

export const UserGroupSchema = z.enum(["Admin", "TrustedUser", "ReadOnlyUser"], {
  required_error: "User group is required",
  invalid_type_error: "User group must be one of: Admin, TrustedUser, ReadOnlyUser",
});

export const UserSchema = z.object({
  username: z
    .string({
      required_error: "Username is required",
      invalid_type_error: "Username must be a string",
    })
    .min(3, "Username must be at least 3 characters long")
    .max(50, "Username must be 50 characters or less")
    .regex(/^[a-zA-Z0-9]+$/, "Username must contain only alphanumeric characters"),
  managerId: z
    .string({
      required_error: "Manager ID is required",
      invalid_type_error: "Manager ID must be a string",
    })
    .min(1, "Manager ID cannot be empty"),
  password: z
    .string({
      invalid_type_error: "Password must be a string",
    })
    .min(8, "Password must be at least 8 characters long")
    .max(128, "Password must be 128 characters or less")
    .optional(),
  first_name: z
    .string({
      invalid_type_error: "First name must be a string",
    })
    .min(1, "First name cannot be empty")
    .max(50, "First name must be 50 characters or less")
    .optional()
    .or(z.literal("")),
  last_name: z
    .string({
      invalid_type_error: "Last name must be a string",
    })
    .min(1, "Last name cannot be empty")
    .max(50, "Last name must be 50 characters or less")
    .optional()
    .or(z.literal("")),
  user_group: UserGroupSchema.default("ReadOnlyUser"),
  created_at: optionalTimestampSchema,
  updated_at: optionalTimestampSchema,
  last_login: z
    .string({
      invalid_type_error: "Last login must be a string",
    })
    .datetime("Last login must be a valid ISO 8601 datetime")
    .nullable()
    .optional(),
});

export const LoginSchema = z.object({
  username: z.string({
    required_error: "Username is required",
    invalid_type_error: "Username must be a string",
  }),
  password: z.string({
    required_error: "Password is required",
    invalid_type_error: "Password must be a string",
  }),
});

export const RegisterSchema = UserSchema.pick({
  username: true,
  first_name: true,
  last_name: true,
  user_group: true,
}).extend({
  password: z
    .string({
      required_error: "Password is required",
      invalid_type_error: "Password must be a string",
    })
    .min(8, "Password must be at least 8 characters long")
    .max(128, "Password must be 128 characters or less"),
});

export const PasswordResetSchema = z.object({
  password: z
    .string({
      required_error: "New password is required",
      invalid_type_error: "Password must be a string",
    })
    .min(8, "Password must be at least 8 characters long")
    .max(128, "Password must be 128 characters or less"),
});

export const UserGroupUpdateSchema = z.object({
  userGroup: UserGroupSchema,
});

// JWT Payload schema
export const JWTPayloadSchema = z.object({
  user_group: UserGroupSchema,
  sub: z.string(), // username - JWT standard claim
  iss: z.string(), // Health Manager ID as issuer - JWT standard claim
  iat: z.number().optional(),
  exp: z.number().optional(),
});

// Response schemas
export const LoginResponseSchema = z.object({
  access_token: z.string(),
  token_type: z.string(),
  expires_in: z.number(),
  user: UserSchema.omit({ password: true }),
});

export const PasswordResetResponseSchema = z.object({
  message: z.string(),
  username: z.string(),
});

export const DeleteUserResponseSchema = z.object({
  message: z.string(),
  username: z.string(),
});

// Type exports
export type User = z.infer<typeof UserSchema>;
export type UserGroup = z.infer<typeof UserGroupSchema>;
export type LoginCredentials = z.infer<typeof LoginSchema>;
export type RegisterCredentials = z.infer<typeof RegisterSchema>;
export type PasswordResetRequest = z.infer<typeof PasswordResetSchema>;
export type UserGroupUpdateRequest = z.infer<typeof UserGroupUpdateSchema>;
export type JWTPayload = z.infer<typeof JWTPayloadSchema>;
export type LoginResponse = z.infer<typeof LoginResponseSchema>;
export type PasswordResetResponse = z.infer<typeof PasswordResetResponseSchema>;
export type DeleteUserResponse = z.infer<typeof DeleteUserResponseSchema>;
