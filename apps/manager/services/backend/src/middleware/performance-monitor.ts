import { Request, Response, NextFunction } from "express";
import { randomUUID } from "crypto";
import log from "../services/logger.js";

// Performance metrics storage
interface PerformanceMetrics {
  requestCount: number;
  totalResponseTime: number;
  averageResponseTime: number;
  slowRequests: number;
  errorCount: number;
  lastReset: Date;
}

interface EndpointMetrics {
  [endpoint: string]: PerformanceMetrics;
}

// In-memory metrics storage (could be moved to Redis for distributed systems)
const endpointMetrics: EndpointMetrics = {};
const SLOW_REQUEST_THRESHOLD = 1000; // 1 second
const METRICS_RESET_INTERVAL = 300000; // 5 minutes

/**
 * Get system memory usage information
 */
function getMemoryUsage() {
  const memUsage = process.memoryUsage();
  return {
    rss: Math.round(memUsage.rss / 1024 / 1024), // MB
    heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024), // MB
    heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024), // MB
    external: Math.round(memUsage.external / 1024 / 1024), // MB
    arrayBuffers: Math.round(memUsage.arrayBuffers / 1024 / 1024), // MB
  };
}

/**
 * Get system CPU usage information
 */
function getCpuUsage() {
  const cpuUsage = process.cpuUsage();
  return {
    user: Math.round(cpuUsage.user / 1000), // milliseconds
    system: Math.round(cpuUsage.system / 1000), // milliseconds
  };
}

/**
 * Update endpoint metrics
 */
function updateEndpointMetrics(endpoint: string, responseTime: number, isError: boolean) {
  if (!endpointMetrics[endpoint]) {
    endpointMetrics[endpoint] = {
      requestCount: 0,
      totalResponseTime: 0,
      averageResponseTime: 0,
      slowRequests: 0,
      errorCount: 0,
      lastReset: new Date(),
    };
  }

  const metrics = endpointMetrics[endpoint];
  metrics.requestCount++;
  metrics.totalResponseTime += responseTime;
  metrics.averageResponseTime = Math.round(metrics.totalResponseTime / metrics.requestCount);

  if (responseTime > SLOW_REQUEST_THRESHOLD) {
    metrics.slowRequests++;
  }

  if (isError) {
    metrics.errorCount++;
  }
}

/**
 * Get endpoint key for metrics tracking
 */
function getEndpointKey(method: string, path: string): string {
  // Normalize path to remove dynamic segments
  const normalizedPath = path
    .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "/:id") // UUIDs
    .replace(/\/\d+/g, "/:id") // Numeric IDs
    .replace(/\/[a-zA-Z0-9_-]+$/g, "/:param"); // Generic parameters

  return `${method} ${normalizedPath}`;
}

/**
 * Reset metrics periodically to prevent memory growth
 */
function resetMetricsIfNeeded() {
  const now = new Date();
  Object.keys(endpointMetrics).forEach((endpoint) => {
    const metrics = endpointMetrics[endpoint];
    if (metrics && now.getTime() - metrics.lastReset.getTime() > METRICS_RESET_INTERVAL) {
      // Log final metrics before reset
      log.info("Endpoint metrics reset", {
        endpoint,
        finalMetrics: {
          requestCount: metrics.requestCount,
          averageResponseTime: metrics.averageResponseTime,
          slowRequests: metrics.slowRequests,
          errorCount: metrics.errorCount,
          errorRate:
            metrics.requestCount > 0 ? ((metrics.errorCount / metrics.requestCount) * 100).toFixed(2) + "%" : "0%",
        },
        resetInterval: METRICS_RESET_INTERVAL / 1000 + "s",
      });

      // Reset metrics
      metrics.requestCount = 0;
      metrics.totalResponseTime = 0;
      metrics.averageResponseTime = 0;
      metrics.slowRequests = 0;
      metrics.errorCount = 0;
      metrics.lastReset = now;
    }
  });
}

/**
 * Performance monitoring middleware
 * Tracks request duration, endpoint metrics, and system health
 */
export function performanceMonitor(req: Request, res: Response, next: NextFunction): void {
  const startTime = Date.now();
  const requestId = (req.headers["x-request-id"] as string) || randomUUID();
  const endpoint = getEndpointKey(req.method, req.path);

  // Add request ID to request for downstream use
  req.headers["x-request-id"] = requestId;

  // Get initial system metrics
  const initialMemory = getMemoryUsage();
  const initialCpu = getCpuUsage();

  // Override res.end to capture response metrics
  const originalEnd = res.end;
  res.end = function (chunk?: any, encoding?: any, cb?: () => void) {
    const endTime = Date.now();
    const responseTime = endTime - startTime;
    const isError = res.statusCode >= 400;
    const isSlowRequest = responseTime > SLOW_REQUEST_THRESHOLD;

    // Get final system metrics
    const finalMemory = getMemoryUsage();
    const finalCpu = getCpuUsage();

    // Update endpoint metrics
    updateEndpointMetrics(endpoint, responseTime, isError);

    // Log performance metrics
    const logLevel = isError ? "warn" : isSlowRequest ? "warn" : "info";
    const logMessage = isError
      ? "Request completed with error"
      : isSlowRequest
        ? "Slow request detected"
        : "Request completed";

    log[logLevel](logMessage, {
      requestId,
      method: req.method,
      path: req.path,
      endpoint,
      statusCode: res.statusCode,
      responseTime,
      isSlowRequest,
      isError,
      userAgent: req.get("User-Agent"),
      ip: req.ip,
      contentLength: res.get("Content-Length") || 0,
      memoryUsage: {
        initial: initialMemory,
        final: finalMemory,
        delta: {
          rss: finalMemory.rss - initialMemory.rss,
          heapUsed: finalMemory.heapUsed - initialMemory.heapUsed,
        },
      },
      cpuUsage: {
        initial: initialCpu,
        final: finalCpu,
        delta: {
          user: finalCpu.user - initialCpu.user,
          system: finalCpu.system - initialCpu.system,
        },
      },
      timestamp: new Date().toISOString(),
    });

    // Log system health warnings if needed
    if (finalMemory.heapUsed > 500) {
      // > 500MB heap usage
      log.warn("High memory usage detected", {
        requestId,
        endpoint,
        heapUsed: finalMemory.heapUsed + "MB",
        threshold: "500MB",
        recommendation: "Consider memory optimization or scaling",
      });
    }

    // Reset metrics periodically
    resetMetricsIfNeeded();

    // Call original end method and return its result
    return originalEnd.call(this, chunk, encoding, cb);
  };

  next();
}

/**
 * Get current performance metrics for all endpoints
 */
export function getPerformanceMetrics(): EndpointMetrics {
  return { ...endpointMetrics };
}

/**
 * System health monitoring middleware
 * Logs periodic system health information
 */
export function systemHealthMonitor(): void {
  const logSystemHealth = () => {
    const memory = getMemoryUsage();
    const cpu = getCpuUsage();
    const uptime = Math.round(process.uptime());

    log.info("System health check", {
      uptime: uptime + "s",
      memoryUsage: memory,
      cpuUsage: cpu,
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      pid: process.pid,
      timestamp: new Date().toISOString(),
    });

    // Log warnings for concerning metrics
    if (memory.heapUsed > 1000) {
      // > 1GB heap usage
      log.warn("Critical memory usage detected", {
        heapUsed: memory.heapUsed + "MB",
        threshold: "1000MB",
        recommendation: "Immediate memory optimization or scaling required",
      });
    }

    if (uptime > 86400) {
      // > 24 hours uptime
      log.info("Long-running process detected", {
        uptime: Math.round(uptime / 3600) + " hours",
        recommendation: "Consider scheduled restarts for memory cleanup",
      });
    }
  };

  // Log system health every 5 minutes
  setInterval(logSystemHealth, 300000);

  // Log initial system health
  logSystemHealth();
}

/**
 * Rate limiting event logger
 * Enhances rate limiting with security event logging
 */
export function rateLimitLogger(req: Request, res: Response, next: NextFunction): void {
  const originalSend = res.send;

  res.send = function (body: any) {
    // Check if this is a rate limit response
    if (res.statusCode === 429) {
      const requestId = (req.headers["x-request-id"] as string) || randomUUID();

      log.warn("Rate limit exceeded", {
        requestId,
        method: req.method,
        path: req.path,
        ip: req.ip,
        userAgent: req.get("User-Agent"),
        rateLimitType: req.path.startsWith("/auth") ? "authentication" : "general",
        securityEvent: true,
        timestamp: new Date().toISOString(),
        recommendation: "Monitor for potential abuse or DDoS attempts",
      });
    }

    return originalSend.call(this, body);
  };

  next();
}
