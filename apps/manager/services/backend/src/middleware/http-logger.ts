import { Request, Response, NextFunction } from "express";
import { randomUUID } from "crypto";
import log from "../services/logger.js";

/**
 * Winston-based HTTP request logging middleware to replace Morgan
 * Provides comprehensive structured logging with correlation IDs
 */

// Interface for request with correlation ID
interface RequestWithCorrelation extends Request {
  correlationId?: string;
  startTime?: number;
}

/**
 * Middleware to add correlation ID to requests
 * This should be applied early in the middleware chain
 */
export function addCorrelationId(req: RequestWithCorrelation, res: Response, next: NextFunction): void {
  // Use existing correlation ID from header or generate new one
  req.correlationId = (req.get("x-request-id") as string) || randomUUID();

  // Add correlation ID to response headers for client tracking
  res.set("x-request-id", req.correlationId);

  // Store start time for duration calculation
  req.startTime = Date.now();

  next();
}

/**
 * Winston-based HTTP logging middleware
 * Logs all HTTP requests with structured data and correlation IDs
 */
export function httpLogger(req: RequestWithCorrelation, res: Response, next: NextFunction): void {
  // Skip logging for health check endpoints to reduce noise
  if (req.path === "/system/health" || req.path === "/health") {
    return next();
  }

  const startTime = req.startTime || Date.now();

  // Log the incoming request
  log.info("HTTP Request", {
    correlationId: req.correlationId,
    method: req.method,
    url: req.url,
    path: req.path,
    userAgent: req.get("User-Agent"),
    ip: req.ip || req.connection.remoteAddress,
    contentLength: req.get("Content-Length"),
    contentType: req.get("Content-Type"),
    referer: req.get("Referer"),
    timestamp: new Date().toISOString(),
    requestHeaders: sanitizeHeaders(req.headers),
    query: Object.keys(req.query).length > 0 ? req.query : undefined,
    params: Object.keys(req.params).length > 0 ? req.params : undefined,
  });

  // Capture the original res.end to log response
  const originalEnd = res.end;

  res.end = function (chunk?: any, encoding?: any, cb?: any): Response {
    const duration = Date.now() - startTime;
    const statusCode = res.statusCode;

    // Determine log level based on status code
    const logLevel = getLogLevelForStatus(statusCode);

    // Log the response
    log[logLevel]("HTTP Response", {
      correlationId: req.correlationId,
      method: req.method,
      url: req.url,
      path: req.path,
      statusCode,
      statusMessage: res.statusMessage,
      duration,
      contentLength: res.get("Content-Length"),
      contentType: res.get("Content-Type"),
      timestamp: new Date().toISOString(),
      responseHeaders: sanitizeHeaders(res.getHeaders()),
      // Performance categorization
      performance: categorizePerformance(duration),
      // HTTP status categorization
      category: categorizeHttpStatus(statusCode),
    });

    // Log slow requests as warnings
    if (duration > 1000) {
      log.warn("Slow HTTP Request", {
        correlationId: req.correlationId,
        method: req.method,
        url: req.url,
        duration,
        statusCode,
        threshold: 1000,
        recommendation: "Consider optimizing this endpoint",
      });
    }

    // Call original end method and return the result
    return originalEnd.call(this, chunk, encoding, cb);
  };

  next();
}

/**
 * Sanitize headers to remove sensitive information
 */
function sanitizeHeaders(headers: any): Record<string, any> {
  const sanitized = { ...headers };

  // Remove sensitive headers
  const sensitiveHeaders = ["authorization", "cookie", "set-cookie", "x-api-key", "x-auth-token", "x-access-token"];

  sensitiveHeaders.forEach((header) => {
    if (sanitized[header]) {
      sanitized[header] = "[REDACTED]";
    }
  });

  // Mask user agent for privacy while keeping debugging info
  if (sanitized["user-agent"]) {
    const userAgent = sanitized["user-agent"];
    sanitized["user-agent"] = maskUserAgent(userAgent);
  }

  return sanitized;
}

/**
 * Mask user agent for privacy while preserving debugging information
 */
function maskUserAgent(userAgent: string): string {
  // Keep browser and version info, mask specific system details
  return userAgent
    .replace(/\([^)]*\)/g, "(system-info-masked)")
    .replace(/\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/g, "ip-masked");
}

/**
 * Determine appropriate log level based on HTTP status code
 */
function getLogLevelForStatus(statusCode: number): "info" | "warn" | "error" {
  if (statusCode >= 500) return "error";
  if (statusCode >= 400) return "warn";
  return "info";
}

/**
 * Categorize HTTP status codes for structured logging
 */
function categorizeHttpStatus(statusCode: number): string {
  if (statusCode >= 200 && statusCode < 300) return "success";
  if (statusCode >= 300 && statusCode < 400) return "redirect";
  if (statusCode >= 400 && statusCode < 500) return "client_error";
  if (statusCode >= 500) return "server_error";
  return "informational";
}

/**
 * Categorize request performance for analytics
 */
function categorizePerformance(duration: number): string {
  if (duration < 100) return "fast";
  if (duration < 500) return "normal";
  if (duration < 1000) return "slow";
  if (duration < 5000) return "very_slow";
  return "critical";
}

/**
 * Module-specific logger configuration
 * Allows different log levels per domain/module
 */
export interface ModuleLogConfig {
  [moduleName: string]: {
    level: string;
    enabled: boolean;
  };
}

// Default module configuration
const defaultModuleConfig: ModuleLogConfig = {
  auth: { level: "info", enabled: true },
  missions: { level: "info", enabled: true },
  "health-checks": { level: "info", enabled: true },
  "health-check-groups": { level: "info", enabled: true },
  "user-settings": { level: "info", enabled: true },
  devtools: { level: "debug", enabled: true },
  system: { level: "warn", enabled: true },
};

/**
 * Get module-specific log configuration
 * Can be extended to read from environment variables or config files
 */
export function getModuleLogConfig(): ModuleLogConfig {
  // In the future, this could read from environment variables like:
  // LOG_LEVEL_AUTH=debug, LOG_LEVEL_MISSIONS=warn, etc.
  const envConfig: ModuleLogConfig = {};

  // Parse environment variables for module-specific log levels
  Object.keys(process.env).forEach((key) => {
    const match = key.match(/^LOG_LEVEL_(.+)$/);
    if (match && match[1]) {
      const moduleName = match[1].toLowerCase().replace(/_/g, "-");
      const level = process.env[key]?.toLowerCase();
      if (level && typeof level === "string") {
        envConfig[moduleName] = {
          level,
          enabled: true,
        };
      }
    }
  });

  // Merge with defaults
  return { ...defaultModuleConfig, ...envConfig };
}

/**
 * Check if logging is enabled for a specific module
 */
export function isModuleLoggingEnabled(moduleName: string): boolean {
  const config = getModuleLogConfig();
  return config[moduleName]?.enabled ?? true;
}

/**
 * Get log level for a specific module
 */
export function getModuleLogLevel(moduleName: string): string {
  const config = getModuleLogConfig();
  return config[moduleName]?.level ?? "info";
}
