import { Request, Response, NextFunction } from "express";
import { randomUUID } from "crypto";
import { AppError, ValidationError } from "../types/index.js";
import { sendError, sendValidationError } from "../helpers/response.js";
import config from "../config/index.js";
import log from "../services/logger.js";

/**
 * Global error handler middleware
 */
export function errorHandler(err: Error | AppError, req: Request, res: Response, _next: NextFunction): void {
  const startTime = Date.now();
  const requestId = (req.headers["x-request-id"] as string) || randomUUID();
  const errorId = randomUUID();

  // Determine error category for structured logging
  const errorCategory = categorizeError(err);

  // Extract user context safely
  const userContext = extractUserContext(req);

  // Create comprehensive error context
  const errorContext: any = {
    errorId,
    requestId,
    category: errorCategory,
    name: err.name,
    message: err.message,
    statusCode: getErrorStatusCode(err),
    timestamp: new Date().toISOString(),
    request: {
      method: req.method,
      path: req.path,
      url: req.url,
      userAgent: req.get("User-Agent"),
      ip: req.ip,
      headers: sanitizeHeaders(req.headers),
      query: req.query,
      params: req.params,
    },
    user: userContext,
    environment: config.server.env,
    duration: Date.now() - startTime,
  };

  // Add stack trace in development or for system errors
  if (config.isDevelopment || errorCategory === "system") {
    errorContext.stack = err.stack;
  }

  // Log error with appropriate level based on category
  logErrorByCategory(errorCategory, errorContext, err);

  // Handle known operational errors
  if (err instanceof AppError) {
    if (err instanceof ValidationError) {
      log.warn("Validation error occurred", {
        ...errorContext,
        validationDetails: err.message,
      });
      sendValidationError(res, err.message);
      return;
    }

    log.warn("Application error occurred", {
      ...errorContext,
      appErrorType: err.constructor.name,
    });
    sendError(res, err.message, err.statusCode);
    return;
  }

  // Handle validation errors
  if (err.name === "ValidationError" && "details" in err) {
    const vError = err as any; // error type
    const messages = vError.details?.map((detail: any) => detail.message) || [err.message];

    log.warn("Validation error occurred", {
      ...errorContext,
      validationErrors: messages,
      validationDetails: vError.details,
    });

    sendValidationError(res, messages);
    return;
  }

  // Handle JWT errors
  if (err.name === "JsonWebTokenError") {
    log.warn("JWT authentication failed", {
      ...errorContext,
      jwtError: "Invalid token format or signature",
      securityEvent: true,
    });
    sendError(res, "Invalid token", 401);
    return;
  }

  if (err.name === "TokenExpiredError") {
    log.warn("JWT token expired", {
      ...errorContext,
      jwtError: "Token has expired",
      securityEvent: true,
    });
    sendError(res, "Token expired", 401);
    return;
  }

  // Handle Redis errors
  if (err.name === "ReplyError" || err.message?.includes("Redis")) {
    log.error("Redis cache operation failed", {
      ...errorContext,
      redisError: err.message,
      cacheOperation: true,
    });

    sendError(res, "Cache operation failed", 500);
    return;
  }

  // Handle syntax errors (bad JSON, etc.)
  if (err instanceof SyntaxError && "body" in err) {
    log.warn("Request body syntax error", {
      ...errorContext,
      syntaxError: err.message,
      bodyParsingError: true,
    });

    sendError(res, "Invalid request body", 400);
    return;
  }

  // Default error response for unhandled errors
  const isDevelopment = config.isDevelopment;
  const message = isDevelopment ? err.message : "Internal server error";
  const statusCode = getErrorStatusCode(err);

  log.error("Unhandled error occurred", {
    ...errorContext,
    unhandledError: true,
    originalMessage: err.message,
  });

  sendError(
    res,
    message,
    statusCode,
    isDevelopment
      ? {
          stack: err.stack,
          name: err.name,
          errorId: errorId,
          requestId: requestId,
        }
      : {
          errorId: errorId,
          requestId: requestId,
        },
  );
}

/**
 * Async error wrapper for route handlers
 */
export function asyncHandler(fn: Function) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Not found error creator
 */
export function createNotFoundError(resource: string = "Resource"): AppError {
  return new AppError(404, `${resource} not found`);
}

/**
 * Validation error creator
 */
export function createValidationError(message: string): ValidationError {
  return new ValidationError(message);
}

/**
 * Handle uncaught errors in async routes
 */
export function handleAsyncErrors(fn: Function) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const requestId = (req.headers["x-request-id"] as string) || randomUUID();
    const startTime = Date.now();

    try {
      await fn(req, res, next);
    } catch (error) {
      // Add request context to error before passing to error handler
      if (error instanceof Error) {
        (error as any).requestId = requestId;
        (error as any).requestStartTime = startTime;
      }

      log.debug("Async route error caught", {
        requestId,
        path: req.path,
        method: req.method,
        duration: Date.now() - startTime,
        errorName: error instanceof Error ? error.name : "Unknown",
      });

      next(error);
    }
  };
}

/**
 * Categorize errors for structured logging
 */
function categorizeError(err: Error | AppError): string {
  // Authentication and authorization errors
  if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
    return "authentication";
  }

  // Validation errors
  if (err instanceof ValidationError || err.name === "ValidationError") {
    return "validation";
  }

  // Application errors
  if (err instanceof AppError) {
    return "application";
  }

  // Cache errors
  if (err.name === "ReplyError" || err.message?.includes("Redis")) {
    return "cache";
  }

  // Request parsing errors
  if (err instanceof SyntaxError && "body" in err) {
    return "request_parsing";
  }

  // Network and external service errors
  if (err.name === "NetworkError" || err.message?.includes("ECONNREFUSED")) {
    return "network";
  }

  // System errors (unhandled)
  return "system";
}

/**
 * Extract user context safely from request
 */
function extractUserContext(req: Request): any {
  try {
    const user = (req as any).user;
    if (user) {
      return {
        username: user.username,
        userGroup: user.userGroup,
        userId: user.id,
      };
    }
  } catch (error) {
    // Ignore errors in user context extraction
  }
  return null;
}

/**
 * Get error status code safely
 */
function getErrorStatusCode(err: Error | AppError): number {
  if (err instanceof AppError) {
    return err.statusCode;
  }

  if ("statusCode" in err && typeof err.statusCode === "number") {
    return err.statusCode;
  }

  // Default status codes based on error type
  if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
    return 401;
  }

  if (err.name === "ValidationError") {
    return 400;
  }

  if (err instanceof SyntaxError) {
    return 400;
  }

  return 500;
}

/**
 * Sanitize headers for logging (remove sensitive information)
 */
function sanitizeHeaders(headers: any): any {
  const sanitized = { ...headers };

  // Remove sensitive headers
  delete sanitized.authorization;
  delete sanitized.cookie;
  delete sanitized["x-api-key"];
  delete sanitized["x-auth-token"];

  // Mask partial values for tracking headers
  if (sanitized["user-agent"]) {
    sanitized["user-agent"] = sanitized["user-agent"].substring(0, 100) + "...";
  }

  return sanitized;
}

/**
 * Log error with appropriate level based on category
 */
function logErrorByCategory(category: string, context: any, _err: Error): void {
  const baseMessage = `${category.charAt(0).toUpperCase() + category.slice(1)} error occurred`;

  switch (category) {
    case "validation":
    case "request_parsing":
    case "authentication":
      log.warn(baseMessage, context);
      break;

    case "application":
      log.warn(baseMessage, context);
      break;

    case "database":
    case "cache":
    case "network":
    case "system":
      log.error(baseMessage, context);
      break;

    default:
      log.error(baseMessage, context);
  }
}
