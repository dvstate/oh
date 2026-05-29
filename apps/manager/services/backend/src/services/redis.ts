import { createClient, RedisClientType } from "redis";
import config from "../config/index.js";
import log from "./logger.js";

let redisClient: RedisClientType | null = null;

/**
 * Connect to Redis with retry strategy
 */
export async function connectRedis(): Promise<RedisClientType> {
  try {
    // Build Redis URL from config
    const redisUrl = config.redis.password
      ? `redis://:${config.redis.password}@${config.redis.host}:${config.redis.port}/${config.redis.db}`
      : `redis://${config.redis.host}:${config.redis.port}/${config.redis.db}`;

    redisClient = createClient({
      url: redisUrl,
      socket: {
        reconnectStrategy: (retries: number) => {
          // Exponential backoff with max delay of 3 seconds
          const delay = Math.min(retries * 100, 3000);
          log.info(`Redis reconnection attempt ${retries}, waiting ${delay}ms`);

          // Stop retrying after 10 attempts
          if (retries > 10) {
            log.error("Redis max retry attempts reached");
            return new Error("Max retry attempts reached");
          }

          return delay;
        },
        connectTimeout: 10000,
      },
    });

    // Set up event handlers
    redisClient.on("error", (err) => {
      log.error("Redis Client Error", { error: err.message });
    });

    redisClient.on("connect", () => {
      log.info("Redis Client Connected");
    });

    redisClient.on("ready", () => {
      log.info("Redis Client Ready");
    });

    redisClient.on("end", () => {
      log.info("Redis Client Connection Ended");
    });

    redisClient.on("reconnecting", () => {
      log.info("Redis Client Reconnecting...");
    });

    // Connect to Redis
    await redisClient.connect();

    // Test the connection
    const pingResult = await redisClient.ping();
    log.success(`Redis connection successful: ${pingResult}`);

    return redisClient;
  } catch (error) {
    log.failure("Failed to connect to Redis", { error: error instanceof Error ? error.message : error });
    throw error;
  }
}

/**
 * Get the Redis client instance
 * Returns null if not initialized (allows lazy initialization)
 */
export function getRedisClient(): RedisClientType | null {
  return redisClient;
}

/**
 * Get Redis client or throw if not connected
 */
export function requireRedisClient(): RedisClientType {
  if (!redisClient) {
    throw new Error("Redis client not initialized. Call connectRedis() first.");
  }
  return redisClient;
}

/**
 * Check if Redis is connected
 */
export function isRedisConnected(): boolean {
  return redisClient?.isOpen ?? false;
}

/**
 * Disconnect from Redis
 */
export async function disconnectRedis(): Promise<void> {
  if (redisClient && redisClient.isOpen) {
    try {
      log.info("Closing Redis connection...");
      await redisClient.quit();
      redisClient = null;
      log.info("Redis connection closed successfully");
    } catch (error) {
      log.error("Error closing Redis connection", { error: error instanceof Error ? error.message : error });
      // Force close if graceful quit fails
      if (redisClient) {
        try {
          await redisClient.disconnect();
          redisClient = null;
          log.info("Redis connection force-closed");
        } catch (forceError) {
          log.error("Failed to force-close Redis connection", {
            error: forceError instanceof Error ? forceError.message : forceError,
          });
        }
      }
    }
  } else if (redisClient) {
    // Connection already closed, just clean up
    redisClient = null;
    log.info("Redis client cleaned up (connection was already closed)");
  }
}

/**
 * Execute a Redis transaction
 */
export async function executeTransaction<T>(
  operations: (multi: ReturnType<RedisClientType["multi"]>) => void,
): Promise<T[]> {
  const client = requireRedisClient();
  const multi = client.multi();
  operations(multi);
  return (await multi.exec()) as T[];
}

/**
 * Helper to set a value with optional TTL
 */
export async function setWithTTL(key: string, value: string | number | Buffer, ttlSeconds?: number): Promise<void> {
  const client = requireRedisClient();

  if (ttlSeconds) {
    await client.setEx(key, ttlSeconds, value.toString());
  } else {
    await client.set(key, value.toString());
  }
}

/**
 * Helper to get and parse JSON
 */
export async function getJSON<T>(key: string): Promise<T | null> {
  const client = requireRedisClient();
  const value = await client.get(key);

  if (!value) {
    return null;
  }

  try {
    return JSON.parse(value) as T;
  } catch (error) {
    log.error(`Failed to parse JSON for key ${key}`, { error: error instanceof Error ? error.message : error });
    return null;
  }
}

/**
 * Helper to set JSON with optional TTL
 */
export async function setJSON(key: string, value: any, ttlSeconds?: number): Promise<void> {
  const jsonString = JSON.stringify(value);
  await setWithTTL(key, jsonString, ttlSeconds);
}

/**
 * Helper to delete multiple keys by pattern
 */
export async function deleteByPattern(pattern: string): Promise<number> {
  const client = requireRedisClient();
  const keys = await client.keys(pattern);

  if (keys.length === 0) {
    return 0;
  }

  return await client.del(keys);
}

// Re-export the Redis client type for use in other modules
export type { RedisClientType };
