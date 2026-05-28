/**
 * Manager ID Service
 *
 * Provides dynamic access to the current effective manager ID.
 * This allows the JWT helper to use the manager ID from Redis
 * (set via admin UI) rather than just the static config value.
 */

import { RedisClientType } from "redis";
import config from "../config/index.js";
import log from "./logger.js";

const SYSTEM_SETTINGS_KEY = "system:settings";
const ENV_MANAGER_ID = process.env.HEALTH_MANAGER_ID;
const DEFAULT_MANAGER_ID = "manager";

// Cached Redis client reference (set by server initialization)
let redisClient: RedisClientType | null = null;

/**
 * Set the Redis client reference for dynamic manager ID lookup
 */
export function setRedisClient(client: RedisClientType | null): void {
  redisClient = client;
}

/**
 * Get the effective manager ID with the following priority:
 * 1. Redis (if set via admin UI)
 * 2. Environment variable HEALTH_MANAGER_ID
 * 3. Default value "manager"
 */
export async function getEffectiveManagerId(): Promise<string> {
  // Try Redis first if available
  if (redisClient) {
    try {
      const data = await redisClient.get(SYSTEM_SETTINGS_KEY);
      if (data) {
        const settings = JSON.parse(data);
        if (settings.managerId && typeof settings.managerId === "string") {
          return settings.managerId;
        }
      }
    } catch (error) {
      log.warn("Failed to get manager ID from Redis, falling back to config", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  // Fall back to environment variable or default
  return ENV_MANAGER_ID || config.auth.healthManagerId || DEFAULT_MANAGER_ID;
}
