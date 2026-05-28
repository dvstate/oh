import { Request, Response } from "express";
import { AuthService } from "./auth.service.js";
import { sendSuccess, sendError, sendValidationError, sendNotFound } from "../../helpers/response.js";
import { UserGroupSchema } from "@odyssey/shared";
import { AuthenticatedRequest } from "../../types/common.types.js";
import {
  RegisterSchema,
  LoginSchema,
  PasswordResetSchema,
  UserGroupUpdateSchema,
  createValidator,
} from "@odyssey/shared";
import log from "../../services/logger.js";

/**
 * Auth controller for HTTP request/response handling
 */
export class AuthController {
  private authService: AuthService;
  private validateRegister = createValidator(RegisterSchema);
  private validateLogin = createValidator(LoginSchema);
  private validatePasswordReset = createValidator(PasswordResetSchema);
  private validateUserGroupUpdate = createValidator(UserGroupUpdateSchema);

  constructor() {
    this.authService = new AuthService();
  }

  /**
   * Register new user
   */
  register = async (req: Request, res: Response): Promise<Response | void> => {
    const startTime = Date.now();
    const requestId = `reg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    log.info("User registration attempt", {
      requestId,
      username: req.body?.username,
      userGroup: req.body?.user_group || "ReadOnlyUser",
      userAgent: req.get("User-Agent"),
      ip: req.ip,
      timestamp: new Date().toISOString(),
    });

    try {
      // Validate request body
      const { error, value } = this.validateRegister.validate(req.body);
      if (error) {
        const duration = Date.now() - startTime;
        log.warn("User registration validation failed", {
          requestId,
          username: req.body?.username,
          validationError: error.details?.[0]?.message,
          duration,
          ip: req.ip,
        });
        return sendValidationError(res, error.details?.[0]?.message || "Validation error");
      }

      // Ensure userGroup has a default value if not provided
      const userWithDefaults = {
        ...value,
        user_group: value.user_group || ("ReadOnlyUser" as const),
      };
      await this.authService.registerUser(userWithDefaults);

      log.info("User registration successful", {
        requestId,
        username: value.username,
        userGroup: userWithDefaults.user_group,
        duration: Date.now() - startTime,
        ip: req.ip,
      });

      // Auto-login after registration by generating a token
      const loginResponse = await this.authService.loginUser({
        username: value.username,
        password: value.password,
      });

      log.info("Auto-login after registration successful", {
        requestId,
        username: value.username,
        userGroup: userWithDefaults.user_group,
        totalDuration: Date.now() - startTime,
        ip: req.ip,
      });

      sendSuccess(res, loginResponse, "Registration successful", 201);
    } catch (error: any) {
      const duration = Date.now() - startTime;
      log.error("User registration failed", {
        requestId,
        username: req.body?.username,
        error: error.message,
        stack: error.stack,
        duration,
        ip: req.ip,
        userAgent: req.get("User-Agent"),
      });

      if (error.message === "User registration is currently disabled") {
        return sendError(res, error.message, 403);
      }
      if (error.message === "Username already exists") {
        return sendError(res, "Please choose a different username", 400);
      }
      sendError(res, error.message || "An error occurred during registration", 400);
    }
  };

  /**
   * Authenticate user login
   */
  login = async (req: Request, res: Response): Promise<Response | void> => {
    const startTime = Date.now();
    const requestId = `login_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    log.info("User login attempt", {
      requestId,
      username: req.body?.username,
      userAgent: req.get("User-Agent"),
      ip: req.ip,
      timestamp: new Date().toISOString(),
    });

    try {
      // Validate request body
      const { error, value } = this.validateLogin.validate(req.body);
      if (error) {
        const duration = Date.now() - startTime;
        log.warn("User login validation failed", {
          requestId,
          username: req.body?.username,
          validationError: error.details?.[0]?.message,
          duration,
          ip: req.ip,
        });
        return sendValidationError(res, error.details?.[0]?.message || "Validation error");
      }

      const loginResponse = await this.authService.loginUser(value);

      log.info("User login successful", {
        requestId,
        username: value.username,
        userGroup: loginResponse.user?.user_group,
        duration: Date.now() - startTime,
        ip: req.ip,
        tokenGenerated: !!loginResponse.access_token,
      });

      sendSuccess(res, loginResponse);
    } catch (error: any) {
      const duration = Date.now() - startTime;

      if (error.message === "Invalid credentials") {
        log.warn("User login failed - invalid credentials", {
          requestId,
          username: req.body?.username,
          duration,
          ip: req.ip,
          userAgent: req.get("User-Agent"),
        });
        return sendError(res, "Username or password is incorrect", 401);
      }

      log.error("User login failed - system error", {
        requestId,
        username: req.body?.username,
        error: error.message,
        stack: error.stack,
        duration,
        ip: req.ip,
        userAgent: req.get("User-Agent"),
      });

      sendError(res, "An error occurred during login");
    }
  };

  /**
   * Logout user (stateless)
   */
  logout = (req: Request, res: Response): void => {
    const requestId = `logout_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    log.info("User logout", {
      requestId,
      ip: req.ip,
      userAgent: req.get("User-Agent"),
      timestamp: new Date().toISOString(),
    });

    // JWT tokens are stateless, so we just return a success message
    // The client should discard the token
    sendSuccess(res, {
      message: "Successfully logged out. Please discard your JWT token.",
    });
  };

  /**
   * Get current user info
   */
  getCurrentUser = async (req: AuthenticatedRequest, res: Response): Promise<Response | void> => {
    const startTime = Date.now();
    const requestId = `getUser_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    log.info("Get current user request", {
      requestId,
      sub: req.user?.sub,
      iss: req.user?.iss,
      user_group: req.user?.user_group,
      ip: req.ip,
      userAgent: req.get("User-Agent"),
      timestamp: new Date().toISOString(),
    });

    try {
      if (!req.user) {
        log.warn("Get current user failed - not authenticated", {
          requestId,
          ip: req.ip,
          duration: Date.now() - startTime,
        });
        return sendError(res, "User not authenticated", 401);
      }

      const user = await this.authService.getUserByUsername(req.user.sub);

      log.info("Get current user successful", {
        requestId,
        sub: req.user?.sub,
        iss: req.user?.iss,
        user_group: req.user?.user_group,
        userGroup: user.user_group,
        duration: Date.now() - startTime,
        ip: req.ip,
      });

      sendSuccess(res, user);
    } catch (error: any) {
      const duration = Date.now() - startTime;
      log.error("Get current user failed", {
        requestId,
        sub: req.user?.sub,
        iss: req.user?.iss,
        user_group: req.user?.user_group,
        error: error.message,
        stack: error.stack,
        duration,
        ip: req.ip,
        userAgent: req.get("User-Agent"),
      });

      if (error.message === "User not found") {
        return sendNotFound(res, "User");
      }
      sendError(res, "An error occurred while retrieving user information");
    }
  };

  /**
   * Get all users (Admin only)
   */
  getAllUsers = async (_req: Request, res: Response): Promise<void> => {
    try {
      const users = await this.authService.getAllUsers();
      sendSuccess(res, users);
    } catch (error: any) {
      log.error("List users error:", error);
      sendError(res, "An error occurred while retrieving users");
    }
  };

  /**
   * Create new user (Admin only)
   */
  createUser = async (req: Request, res: Response): Promise<Response | void> => {
    try {
      // Validate request body
      const { error, value } = this.validateRegister.validate(req.body);
      if (error) {
        return sendValidationError(res, error.details?.[0]?.message || "Validation error");
      }

      // Ensure userGroup has a default value if not provided
      const userWithDefaults = {
        ...value,
        user_group: value.user_group || UserGroupSchema.enum.ReadOnlyUser,
      };
      const user = await this.authService.createUser(userWithDefaults);
      sendSuccess(res, user, "User created successfully", 201);
    } catch (error: any) {
      log.error("Create user error:", error);
      if (error.message === "Username already exists") {
        return sendError(res, "Please choose a different username", 400);
      }
      sendError(res, "An error occurred during user creation");
    }
  };

  /**
   * Update user group (Admin only)
   */
  updateUserGroup = async (req: Request, res: Response): Promise<Response | void> => {
    try {
      const { username } = req.params;
      if (!username) {
        return sendError(res, "Username parameter is required", 400);
      }

      // Validate request body
      const { error, value } = this.validateUserGroupUpdate.validate(req.body);
      if (error) {
        return sendValidationError(res, error.details?.[0]?.message || "Validation error");
      }

      const user = await this.authService.updateUserGroup(username, value.userGroup);
      sendSuccess(res, user);
    } catch (error: any) {
      log.error("Update user group error:", error);
      if (error.message === "User not found") {
        return sendNotFound(res, "User");
      }
      sendError(res, "An error occurred while updating user group");
    }
  };

  /**
   * Reset user password (Admin only)
   */
  resetUserPassword = async (req: Request, res: Response): Promise<Response | void> => {
    try {
      const { username } = req.params;
      if (!username) {
        return sendError(res, "Username parameter is required", 400);
      }

      // Validate request body
      const { error, value } = this.validatePasswordReset.validate(req.body);
      if (error) {
        return sendValidationError(res, error.details?.[0]?.message || "Validation error");
      }

      const result = await this.authService.resetUserPassword(username, value.password);
      sendSuccess(res, result);
    } catch (error: any) {
      log.error("Reset password error:", error);
      if (error.message === "User not found") {
        return sendNotFound(res, "User");
      }
      sendError(res, "An error occurred while resetting password");
    }
  };

  /**
   * Delete user (Admin only)
   */
  deleteUser = async (req: AuthenticatedRequest, res: Response): Promise<Response | void> => {
    try {
      const { username } = req.params;
      if (!username) {
        return sendError(res, "Username parameter is required", 400);
      }
      if (!req.user) {
        return sendError(res, "User not authenticated", 401);
      }
      const currentUsername = req.user?.sub;

      const result = await this.authService.deleteUser(username, currentUsername);
      sendSuccess(res, result);
    } catch (error: any) {
      log.error("Delete user error:", error);
      if (error.message === "User not found") {
        return sendNotFound(res, "User");
      }
      if (error.message === "Administrators cannot delete their own account") {
        return sendError(res, error.message, 400);
      }
      sendError(res, "An error occurred while deleting user");
    }
  };

  /**
   * Get current manager's public key
   */
  getPublicKey = async (_req: Request, res: Response): Promise<Response | void> => {
    const startTime = Date.now();
    const requestId = `getPublicKey_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    log.info("Get public key request", {
      requestId,
      timestamp: new Date().toISOString(),
    });

    try {
      const publicKey = await this.authService.getPublicKey();

      log.info("Get public key successful", {
        requestId,
        duration: Date.now() - startTime,
        publicKeyLength: publicKey.length,
      });

      sendSuccess(res, { publicKey });
    } catch (error: any) {
      const duration = Date.now() - startTime;
      log.error("Get public key failed", {
        requestId,
        error: error.message,
        stack: error.stack,
        duration,
      });

      sendError(res, "An error occurred while retrieving public key");
    }
  };

  /**
   * Get current manager's issuer id
   */
  getIssuerId = async (_req: Request, res: Response): Promise<Response | void> => {
    const startTime = Date.now();
    const requestId = `getIssuerId_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    log.info("Get issuer id request", {
      requestId,
      timestamp: new Date().toISOString(),
    });

    try {
      const issuerId = await this.authService.getIssuerId();

      log.info("Get issuer id successful", {
        requestId,
        duration: Date.now() - startTime,
        issuerIdLength: issuerId.length,
      });

      sendSuccess(res, { issuerId });
    } catch (error: any) {
      const duration = Date.now() - startTime;
      log.error("Get issuer id failed", {
        requestId,
        error: error.message,
        stack: error.stack,
        duration,
      });

      sendError(res, "An error occurred while retrieving issuer id");
    }
  };

  /**
   * Get manager configuration for server integration (Admin only)
   */
  getManagerConfig = async (_req: Request, res: Response): Promise<Response | void> => {
    const startTime = Date.now();
    const requestId = `getManagerConfig_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    log.info("Get manager configuration request", {
      requestId,
      timestamp: new Date().toISOString(),
    });

    try {
      const managerConfig = await this.authService.getManagerConfig();

      log.info("Get manager configuration successful", {
        requestId,
        duration: Date.now() - startTime,
        managerId: managerConfig.id,
      });

      sendSuccess(res, managerConfig);
    } catch (error: any) {
      const duration = Date.now() - startTime;
      log.error("Get manager configuration failed", {
        requestId,
        error: error.message,
        stack: error.stack,
        duration,
      });

      sendError(res, "An error occurred while retrieving manager configuration");
    }
  };

  /**
   * Refresh JWT token for authenticated user
   * Generates a new JWT signed with the current private key
   * Used after bootstrap to ensure the JWT matches the registered public key
   */
  refreshToken = async (req: AuthenticatedRequest, res: Response): Promise<Response | void> => {
    const startTime = Date.now();
    const requestId = `refreshToken_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    log.info("Token refresh request", {
      requestId,
      sub: req.user?.sub,
      iss: req.user?.iss,
      user_group: req.user?.user_group,
      ip: req.ip,
      userAgent: req.get("User-Agent"),
      timestamp: new Date().toISOString(),
    });

    try {
      if (!req.user) {
        log.warn("Token refresh failed - not authenticated", {
          requestId,
          ip: req.ip,
          duration: Date.now() - startTime,
        });
        return sendError(res, "User not authenticated", 401);
      }

      const loginResponse = await this.authService.refreshToken(req.user.sub, req.user.user_group);

      log.info("Token refresh successful", {
        requestId,
        sub: req.user.sub,
        user_group: loginResponse.user?.user_group,
        duration: Date.now() - startTime,
        ip: req.ip,
        tokenGenerated: !!loginResponse.access_token,
      });

      sendSuccess(res, loginResponse, "Token refreshed successfully");
    } catch (error: any) {
      const duration = Date.now() - startTime;
      log.error("Token refresh failed", {
        requestId,
        sub: req.user?.sub,
        error: error.message,
        stack: error.stack,
        duration,
        ip: req.ip,
        userAgent: req.get("User-Agent"),
      });

      if (error.message === "User not found") {
        return sendNotFound(res, "User");
      }
      sendError(res, "An error occurred while refreshing token");
    }
  };
}
