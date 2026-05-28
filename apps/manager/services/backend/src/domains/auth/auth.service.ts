import { AuthRepository } from "./auth.repository.js";
import { hashPassword, comparePassword } from "../../helpers/password.js";
import { generateToken } from "../../helpers/jwt.js";
import {
  UserGroup,
  UserGroupSchema,
  User,
  JWTPayload,
  RegisterCredentials,
  LoginResponse,
  LoginCredentials,
  PasswordResetResponse,
  DeleteUserResponse,
} from "@odyssey/shared/auth";
import config from "../../config/index.js";
import log from "../../services/logger.js";
import { keyManager } from "../../services/key-manager.js";
import { getEffectiveManagerId } from "../../services/manager-id.js";

/**
 * Auth service for business logic
 */
export class AuthService {
  private authRepository: AuthRepository;

  constructor() {
    this.authRepository = new AuthRepository();
  }

  /**
   * Register new user
   */
  async registerUser(userData: RegisterCredentials): Promise<Omit<User, "password">> {
    const { username, password, first_name, last_name, user_group } = userData;

    // Check if registration is allowed
    if (!config.auth.allowUserSignup) {
      throw new Error("User registration is currently disabled");
    }

    // Check if user already exists
    const existingUser = await this.authRepository.userExists(username);
    if (existingUser) {
      throw new Error("Username already exists");
    }

    // Hash password
    const hashedPassword = await hashPassword(password);

    // Create user object
    const user: User = {
      username: username.toLowerCase(),
      managerId: config.auth.healthManagerId,
      password: hashedPassword,
      first_name: first_name || "",
      last_name: last_name || "",
      user_group: user_group || UserGroupSchema.enum.ReadOnlyUser,
      created_at: new Date().toISOString(),
      last_login: null,
    };

    // Store user
    await this.authRepository.createUser(user);

    // Return user without password
    const { password: _, ...userResponse } = user;
    return userResponse;
  }

  /**
   * Authenticate user login
   */
  async loginUser(credentials: LoginCredentials): Promise<LoginResponse> {
    const { username, password } = credentials;

    // Get user from database
    const user = await this.authRepository.getUserByUsername(username);
    if (!user) {
      throw new Error("Invalid credentials");
    }

    // Ensure backward compatibility - add userGroup if missing
    if (!user.user_group) {
      user.user_group = UserGroupSchema.enum.ReadOnlyUser;
      await this.authRepository.updateUser(user.username, { user_group: user.user_group });
    }

    // Verify password
    const isValidPassword = await comparePassword(password, user.password!);
    if (!isValidPassword) {
      log.error(`❌ Login failed for user '${username}': Invalid password`);
      throw new Error("Invalid credentials");
    }

    log.info(`✅ Login successful for user '${username}' with userGroup '${user.user_group}'`);

    // Update last login
    const updatedUser = await this.authRepository.updateUser(user.username, {
      last_login: new Date().toISOString(),
    });

    // Get the effective manager ID dynamically
    const effectiveManagerId = await this.getIssuerId();

    // Generate JWT token
    const jwtPayload: JWTPayload = {
      iss: effectiveManagerId,
      sub: updatedUser.username, // Using username as subject (JWT standard)
      user_group: updatedUser.user_group,
    };
    const accessToken = await generateToken(jwtPayload);

    // Return login response
    const { password: _, ...userResponse } = updatedUser;
    return {
      access_token: accessToken,
      token_type: "bearer",
      expires_in: config.auth.jwtExpirationHours * 3600,
      user: {
        ...userResponse,
        managerId: effectiveManagerId,
      },
    };
  }

  /**
   * Get user by username
   */
  async getUserByUsername(username: string): Promise<Omit<User, "password">> {
    const user = await this.authRepository.getUserByUsername(username);
    if (!user) {
      throw new Error("User not found");
    }

    const { password: _, ...userResponse } = user;
    return {
      ...userResponse,
      managerId: config.auth.healthManagerId,
    };
  }

  /**
   * Get all users (Admin only)
   */
  async getAllUsers(): Promise<Omit<User, "password">[]> {
    return await this.authRepository.getAllUsers();
  }

  /**
   * Create new user (Admin only)
   */
  async createUser(userData: RegisterCredentials): Promise<Omit<User, "password">> {
    const { username, password, first_name, last_name, user_group } = userData;

    // Check if user already exists
    const existingUser = await this.authRepository.userExists(username);
    if (existingUser) {
      throw new Error("Username already exists");
    }

    // Hash password
    const hashedPassword = await hashPassword(password);

    // Create user object
    const user: User = {
      username: username.toLowerCase(),
      managerId: config.auth.healthManagerId,
      password: hashedPassword,
      first_name: first_name || "",
      last_name: last_name || "",
      user_group: user_group || UserGroupSchema.enum.ReadOnlyUser,
      created_at: new Date().toISOString(),
      last_login: null,
    };

    // Store user
    await this.authRepository.createUser(user);

    // Return user without password
    const { password: _, ...userResponse } = user;
    return userResponse;
  }

  /**
   * Update user group (Admin only)
   */
  async updateUserGroup(username: string, user_group: UserGroup): Promise<Omit<User, "password">> {
    const updatedUser = await this.authRepository.updateUser(username, { user_group });
    const { password: _, ...userResponse } = updatedUser;
    return {
      ...userResponse,
      managerId: config.auth.healthManagerId,
    };
  }

  /**
   * Reset user password (Admin only)
   */
  async resetUserPassword(username: string, newPassword: string): Promise<PasswordResetResponse> {
    // Hash new password
    const hashedPassword = await hashPassword(newPassword);

    await this.authRepository.updateUser(username, { password: hashedPassword });

    return {
      message: "Password reset successfully",
      username,
    };
  }

  /**
   * Delete user (Admin only)
   */
  async deleteUser(username: string, currentUsername: string): Promise<DeleteUserResponse> {
    // Prevent admin from deleting themselves
    if (username.toLowerCase() === currentUsername.toLowerCase()) {
      throw new Error("Administrators cannot delete their own account");
    }

    const deleted = await this.authRepository.deleteUser(username);
    if (!deleted) {
      throw new Error("User not found");
    }

    return {
      message: "User deleted successfully",
      username: username.toLowerCase(),
    };
  }

  /**
   * Get current manager's public key
   */
  async getPublicKey(): Promise<string> {
    // Ensure key manager is initialized
    await keyManager.initialize();

    // Get the public key from the key manager
    return keyManager.getPublicKey();
  }

  /**
   * Get current manager's issuer id (dynamically from Redis, ENV, or default)
   */
  async getIssuerId(): Promise<string> {
    return await getEffectiveManagerId();
  }

  /**
   * Get manager configuration for server integration
   */
  async getManagerConfig(): Promise<{
    id: string;
    name: string;
    description: string;
    publicKey: string;
    createdAt: string;
    updatedAt: string;
  }> {
    // Get the public key and manager ID
    const publicKey = await this.getPublicKey();
    const effectiveManagerId = await this.getIssuerId();

    // Get current timestamp
    const currentTime = new Date().toISOString();

    // Return the manager configuration
    return {
      id: effectiveManagerId,
      name: "Odyssey Health Manager",
      description: "A description to help identify this instance.",
      publicKey,
      createdAt: currentTime,
      updatedAt: currentTime,
    };
  }

  /**
   * Refresh JWT token for authenticated user
   * This generates a new JWT signed with the current private key
   * Used after bootstrap to ensure the JWT matches the registered public key
   */
  async refreshToken(username: string, _currentUserGroup: string): Promise<LoginResponse> {
    // Get user from database to ensure they still exist and get latest info
    const user = await this.authRepository.getUserByUsername(username);
    if (!user) {
      throw new Error("User not found");
    }

    // Ensure backward compatibility - add userGroup if missing
    if (!user.user_group) {
      user.user_group = UserGroupSchema.enum.ReadOnlyUser;
      await this.authRepository.updateUser(user.username, { user_group: user.user_group });
    }

    log.info(`🔄 Refreshing JWT token for user '${username}'`);

    // Get the effective manager ID dynamically
    const effectiveManagerId = await this.getIssuerId();

    // Generate new JWT token with current private key
    const jwtPayload: JWTPayload = {
      iss: effectiveManagerId,
      sub: user.username,
      user_group: user.user_group,
    };
    const accessToken = await generateToken(jwtPayload);

    // Return login response with new token
    const { password: _, ...userResponse } = user;
    return {
      access_token: accessToken,
      token_type: "bearer",
      expires_in: config.auth.jwtExpirationHours * 3600,
      user: {
        ...userResponse,
        managerId: effectiveManagerId,
      },
    };
  }
}
