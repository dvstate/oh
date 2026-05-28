import { Request, Response, NextFunction } from "express";
import { sendNotFound } from "../helpers/response.js";
import log from "../services/logger.js";

/**
 * 404 Not Found middleware
 * This should be the last middleware in the chain
 */
export function notFoundHandler(req: Request, res: Response, _next: NextFunction): void {
  // Log 404 requests for monitoring
  log.info(`404 - Not Found: ${req.method} ${req.originalUrl}`);

  // Send standardized not found response
  sendNotFound(res, `Route ${req.originalUrl}`);
}

/**
 * Alternative not found handler with more details
 */
export function detailedNotFoundHandler(req: Request, res: Response, _next: NextFunction): void {
  const message = `Cannot ${req.method} ${req.originalUrl}`;

  // Log with additional details
  log.info("404 - Not Found:", {
    method: req.method,
    url: req.originalUrl,
    ip: req.ip,
    userAgent: req.get("user-agent"),
  });

  res.status(404).json({
    success: false,
    error: "Not Found",
    message,
    path: req.originalUrl,
    method: req.method,
    timestamp: new Date().toISOString(),
  });
}

/**
 * Create a custom not found handler with specific message
 */
export function createNotFoundHandler(resourceType: string = "Resource") {
  return (_req: Request, res: Response, _next: NextFunction): void => {
    sendNotFound(res, resourceType);
  };
}
