import { getRedisClient, setJSON } from "./redis.js";
import { hashPassword } from "../helpers/password.js";
import { UserGroupSchema, User } from "@odyssey/shared/auth";
import { RedisKeys } from "../types/index.js";
import log from "./logger.js";

/**
 * Bootstrap configuration interface
 */
interface BootstrapConfig {
  adminUsername?: string;
  adminPassword?: string;
  adminFirstName?: string;
  adminLastName?: string;
}

/**
 * Admin user bootstrap function
 * Creates an admin user if it doesn't exist and credentials are provided
 */
export async function ensureAdminUser(customConfig?: BootstrapConfig): Promise<void> {
  // Use custom config or fall back to environment variables
  const adminUsername = customConfig?.adminUsername || process.env.ADMIN_USERNAME;
  const adminPassword = customConfig?.adminPassword || process.env.ADMIN_PASSWORD;
  const adminFirstName = customConfig?.adminFirstName || "System";
  const adminLastName = customConfig?.adminLastName || "Administrator";

  // Only proceed if both username and password are provided
  if (!adminUsername || !adminPassword) {
    log.info("No admin user credentials provided, skipping admin user creation");
    return;
  }

  try {
    const redis = getRedisClient();
    if (!redis) {
      throw new Error("Redis client not available for admin user creation");
    }

    const userKey = RedisKeys.USER(adminUsername.toLowerCase());
    const existingUser = await redis.get(userKey);

    if (existingUser) {
      log.info(`Admin user '${adminUsername}' already exists, skipping creation`);
      return;
    }

    // Create admin user
    const hashedPassword = await hashPassword(adminPassword);

    const adminUser: User = {
      username: adminUsername.toLowerCase(),
      managerId: process.env.HEALTH_MANAGER_ID || "",
      password: hashedPassword,
      first_name: adminFirstName,
      last_name: adminLastName,
      user_group: UserGroupSchema.enum.Admin,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    // Store admin user in Redis
    await setJSON(userKey, adminUser);
    await redis.sAdd(RedisKeys.ALL_USERS, adminUser.username);

    log.success(`Admin user '${adminUsername}' created successfully`);
  } catch (error) {
    log.failure("Failed to create admin user", { error: error instanceof Error ? error.message : error });
    throw error;
  }
}

/**
 * Initialize default health checks
 */
export async function initializeDefaultHealthChecks(): Promise<void> {
  try {
    const redis = getRedisClient();
    if (!redis) {
      log.warning("Redis not available for health checks initialization");
      return;
    }

    // Check if health checks already exist
    const existingChecks = await redis.sMembers(RedisKeys.ALL_HEALTH_CHECKS);
    if (existingChecks.length > 0) {
      log.info(`${existingChecks.length} health checks already exist, skipping initialization`);
      return;
    }

    // TODO: Add default health checks here when needed
    log.info("No default health checks to initialize");
  } catch (error) {
    log.warning("Failed to initialize health checks", { error: error instanceof Error ? error.message : error });
    // Don't throw - this is not critical for startup
  }
}

/**
 * Initialize default health check groups
 */
export async function initializeDefaultHealthCheckGroups(): Promise<void> {
  try {
    const redis = getRedisClient();
    if (!redis) {
      log.warning("Redis not available for health check groups initialization");
      return;
    }

    // Check if groups already exist
    const existingGroups = await redis.sMembers(RedisKeys.ALL_HEALTH_CHECK_GROUPS);
    if (existingGroups.length > 0) {
      log.info(`${existingGroups.length} health check groups already exist, skipping initialization`);
      return;
    }

    // TODO: Add default health check groups here when needed
    log.info("No default health check groups to initialize");
  } catch (error) {
    log.warning("Failed to initialize health check groups", { error: error instanceof Error ? error.message : error });
    // Don't throw - this is not critical for startup
  }
}

/**
 * Run all bootstrap functions
 */
export async function runBootstrap(config?: BootstrapConfig): Promise<void> {
  log.startup("Running bootstrap tasks...");

  try {
    // Ensure admin user exists
    await ensureAdminUser(config);

    // Initialize default data
    await initializeDefaultHealthChecks();
    await initializeDefaultHealthCheckGroups();

    log.success("Bootstrap completed successfully");
  } catch (error) {
    log.failure("Bootstrap failed", { error: error instanceof Error ? error.message : error });
    throw error;
  }
}

/**
 * Clean up function for testing
 */
export async function cleanupBootstrap(): Promise<void> {
  const redis = getRedisClient();
  if (!redis) {
    return;
  }

  try {
    // Clean up test admin user if it exists
    const testAdminKey = RedisKeys.USER("testadmin");
    const exists = await redis.exists(testAdminKey);
    if (exists) {
      await redis.del(testAdminKey);
      await redis.sRem(RedisKeys.ALL_USERS, "testadmin");
      log.info("🧹 Cleaned up test admin user");
    }
  } catch (error) {
    log.warning("Failed to cleanup bootstrap data", { error: error instanceof Error ? error.message : error });
  }
}
