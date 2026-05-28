import { z } from "zod";

/**
 * SSH Connection Status enum
 */
export const SSHConnectionStatusSchema = z.enum(["connecting", "authenticating", "ready", "disconnected"]);

export type SSHConnectionStatus = z.infer<typeof SSHConnectionStatusSchema>;

/**
 * SSH Connection Parameters - used to establish connection
 */
export const SSHConnectionParamsSchema = z.object({
  server: z.string().min(1, "Server address is required"),
  port: z.number().int().min(1).max(65535).default(22),
  username: z.string().min(1, "Username is required"),
});

export type SSHConnectionParams = z.infer<typeof SSHConnectionParamsSchema>;

/**
 * SSH Client Messages - sent from browser to server
 */
export const SSHClientAuthMessageSchema = z.object({
  type: z.literal("auth"),
  password: z.string(),
});

export const SSHClientDataMessageSchema = z.object({
  type: z.literal("data"),
  data: z.string(),
});

export const SSHClientResizeMessageSchema = z.object({
  type: z.literal("resize"),
  cols: z.number().int().positive(),
  rows: z.number().int().positive(),
});

export const SSHClientMessageSchema = z.discriminatedUnion("type", [
  SSHClientAuthMessageSchema,
  SSHClientDataMessageSchema,
  SSHClientResizeMessageSchema,
]);

export type SSHClientMessage = z.infer<typeof SSHClientMessageSchema>;

/**
 * SSH Server Messages - sent from server to browser
 */
export const SSHServerStatusMessageSchema = z.object({
  type: z.literal("status"),
  status: SSHConnectionStatusSchema,
  message: z.string().optional(),
});

export const SSHServerDataMessageSchema = z.object({
  type: z.literal("data"),
  data: z.string(),
});

export const SSHServerErrorMessageSchema = z.object({
  type: z.literal("error"),
  error: z.string(),
});

export const SSHServerMessageSchema = z.discriminatedUnion("type", [
  SSHServerStatusMessageSchema,
  SSHServerDataMessageSchema,
  SSHServerErrorMessageSchema,
]);

export type SSHServerMessage = z.infer<typeof SSHServerMessageSchema>;

/**
 * SSH Session - server-side session state
 */
export const SSHSessionSchema = z.object({
  id: z.string().uuid(),
  userId: z.string(),
  username: z.string(),
  targetServer: z.string(),
  targetPort: z.number().int(),
  sshUsername: z.string(),
  status: SSHConnectionStatusSchema,
  createdAt: z.date(),
  lastActivityAt: z.date(),
});

export type SSHSession = z.infer<typeof SSHSessionSchema>;

/**
 * SSH Service Configuration
 */
export const SSHServiceConfigSchema = z.object({
  connectionTimeout: z.number().int().positive().default(30000), // 30 seconds
  idleTimeout: z.number().int().positive().default(3600000), // 1 hour
  maxSessions: z.number().int().positive().default(5),
});

export type SSHServiceConfig = z.infer<typeof SSHServiceConfigSchema>;

/**
 * Default SSH service configuration values
 */
export const DEFAULT_SSH_CONFIG: SSHServiceConfig = {
  connectionTimeout: 30000, // 30 seconds
  idleTimeout: 3600000, // 1 hour
  maxSessions: 5,
};
