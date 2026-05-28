import { Request, Response, NextFunction } from "express";
import { verifyToken } from "../helpers/jwt.js";
import { UserGroup, UserGroupSchema } from "@odyssey/shared";
import { AuthenticatedRequest } from "../types/common.types.js";
import { sendUnauthorized, sendForbidden } from "../helpers/response.js";
import log from "../services/logger.js";

/**
 * Middleware to verify JWT token and attach user to request
 */
export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      sendUnauthorized(res, "No authorization header provided");
      return;
    }

    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : authHeader;

    if (!token) {
      sendUnauthorized(res, "No token provided");
      return;
    }

    try {
      const decoded = await verifyToken(token);
      (req as AuthenticatedRequest).user = decoded;
      next();
    } catch (error) {
      if (error instanceof Error) {
        if (error.message === "Token has expired") {
          sendUnauthorized(res, "Token has expired");
        } else if (error.message === "Invalid token") {
          sendUnauthorized(res, "Invalid token");
        } else {
          sendUnauthorized(res, "Authentication failed");
        }
      } else {
        sendUnauthorized(res, "Authentication failed");
      }
    }
  } catch (error) {
    log.error("Authentication middleware error:", error);
    sendUnauthorized(res, "Authentication failed");
  }
}

/**
 * Middleware to check if user has required permissions
 */
export function authorize(...allowedGroups: UserGroup[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authenticatedReq = req as AuthenticatedRequest;

    if (!authenticatedReq.user) {
      sendUnauthorized(res, "User not authenticated");
      return;
    }

    if (!allowedGroups.includes(authenticatedReq.user.user_group)) {
      sendForbidden(res, "Insufficient permissions");
      return;
    }

    next();
  };
}

/**
 * Middleware to check if user is an admin
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const authenticatedReq = req as AuthenticatedRequest;

  if (!authenticatedReq.user) {
    sendUnauthorized(res, "User not authenticated");
    return;
  }

  if (authenticatedReq.user.user_group !== UserGroupSchema.enum.Admin) {
    sendForbidden(res, "Admin access required");
    return;
  }

  next();
}

/**
 * Middleware to check if user is at least a trusted user
 */
export function requireTrustedUser(req: Request, res: Response, next: NextFunction): void {
  const authenticatedReq = req as AuthenticatedRequest;

  if (!authenticatedReq.user) {
    sendUnauthorized(res, "User not authenticated");
    return;
  }

  const allowedGroups: UserGroup[] = [UserGroupSchema.enum.Admin, UserGroupSchema.enum.TrustedUser];

  if (!allowedGroups.includes(authenticatedReq.user.user_group)) {
    sendForbidden(res, "Trusted user access required");
    return;
  }

  next();
}

/**
 * Optional authentication - attaches user if token is valid, but doesn't fail if not
 */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      next();
      return;
    }

    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : authHeader;

    if (!token) {
      next();
      return;
    }

    try {
      const decoded = await verifyToken(token);
      (req as AuthenticatedRequest).user = decoded;
    } catch {
      // Ignore token errors for optional auth
    }

    next();
  } catch (error) {
    // Log error but continue
    log.error("Optional auth error:", error);
    next();
  }
}
