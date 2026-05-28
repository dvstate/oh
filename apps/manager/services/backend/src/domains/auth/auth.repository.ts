import { getRedisClient } from "../../services/redis.js";
import { User } from "@odyssey/shared/auth";
import type { RedisClientType } from "redis";

/**
 * Auth repository for data access operations
 */
export class AuthRepository {
  private redis: RedisClientType | null = null;

  /**
   * Get Redis client (lazy initialization)
   */
  private getRedis(): RedisClientType {
    if (!this.redis) {
      this.redis = getRedisClient();
      if (!this.redis) {
        throw new Error("Redis client not available. Ensure Redis is connected.");
      }
    }
    return this.redis;
  }

  /**
   * Get user by username
   */
  async getUserByUsername(username: string): Promise<User | null> {
    const userJson = await this.getRedis().get(`user:${username.toLowerCase()}`);
    return userJson ? JSON.parse(userJson) : null;
  }

  /**
   * Create new user
   */
  async createUser(user: User): Promise<User> {
    const userKey = `user:${user.username}`;
    const redis = this.getRedis();
    await redis.set(userKey, JSON.stringify(user));
    await redis.sAdd("user_index", user.username);
    return user;
  }

  /**
   * Update user
   */
  async updateUser(username: string, updates: Partial<User>): Promise<User> {
    const user = await this.getUserByUsername(username);
    if (!user) {
      throw new Error("User not found");
    }

    const updatedUser = { ...user, ...updates };
    await this.getRedis().set(`user:${username.toLowerCase()}`, JSON.stringify(updatedUser));
    return updatedUser;
  }

  /**
   * Delete user
   */
  async deleteUser(username: string): Promise<boolean> {
    const userKey = `user:${username.toLowerCase()}`;
    const redis = this.getRedis();
    const deleted = await redis.del(userKey);
    await redis.sRem("user_index", username.toLowerCase());
    return deleted > 0;
  }

  /**
   * Get all users (without passwords)
   */
  async getAllUsers(): Promise<Omit<User, "password">[]> {
    const redis = this.getRedis();
    const usernames = await redis.sMembers("user_index");
    const users: Omit<User, "password">[] = [];

    for (const username of usernames) {
      const userJson = await redis.get(`user:${username}`);
      if (userJson) {
        const user = JSON.parse(userJson) as User;
        const { password, ...userResponse } = user;
        users.push(userResponse);
      }
    }

    // Sort users by username
    users.sort((a, b) => a.username.localeCompare(b.username));
    return users;
  }

  /**
   * Check if user exists
   */
  async userExists(username: string): Promise<boolean> {
    const user = await this.getUserByUsername(username);
    return user !== null;
  }
}
