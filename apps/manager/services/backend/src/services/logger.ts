import winston from "winston";
import DailyRotateFile from "winston-daily-rotate-file";
import path from "path";
import fs from "fs";

// Get configuration from environment
const logLevel = process.env.LOG_LEVEL?.toLowerCase() || "info";
const nodeEnv = process.env.NODE_ENV || "development";
const silentLogs = process.env.SILENT_LOGS === "true";

// Ensure logs directory exists
const logsDir = nodeEnv === "testing" ? path.join(process.cwd(), "tests", "logs") : path.join(process.cwd(), "logs");

if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// Custom format for development
const developmentFormat = winston.format.combine(
  winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
  winston.format.errors({ stack: true }),
  winston.format.colorize(),
  winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
    let log = `${timestamp} [${level}]: ${message}`;

    // Add stack trace for errors
    if (stack) {
      log += `\n${stack}`;
    }

    // Add metadata if present
    const metaKeys = Object.keys(meta);
    if (metaKeys.length > 0) {
      log += `\n${JSON.stringify(meta, null, 2)}`;
    }

    return log;
  }),
);

// Production format (structured JSON for log aggregation)
const productionFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  winston.format.json(),
  // Add additional metadata for log aggregation
  winston.format.printf((info) => {
    const { timestamp, level, message, ...otherInfo } = info;

    const logEntry = {
      "@timestamp": timestamp,
      level,
      message,
      service: "odyssey-health-manager-backend",
      environment: nodeEnv,
      version: process.env.npm_package_version || "unknown",
      nodeVersion: process.version,
      pid: process.pid,
      hostname: process.env.HOSTNAME || "unknown",
      ...otherInfo,
    };

    return JSON.stringify(logEntry);
  }),
);

// Testing format (simple file format)
const testingFormat = winston.format.combine(
  winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
  winston.format.errors({ stack: true }),
  winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
    let log = `${timestamp} [${level.toUpperCase()}]: ${message}`;

    if (stack) {
      log += `\n${stack}`;
    }

    const metaKeys = Object.keys(meta);
    if (metaKeys.length > 0) {
      log += ` ${JSON.stringify(meta)}`;
    }

    return log;
  }),
);

// Create transports based on environment
const transports: winston.transport[] = [];

// Console transport (disabled in testing unless explicitly enabled)
if (nodeEnv !== "testing" || process.env.ENABLE_CONSOLE_LOGS === "true") {
  transports.push(
    new winston.transports.Console({
      silent: silentLogs,
      format: nodeEnv === "production" ? productionFormat : developmentFormat,
    }),
  );
}

// File transports
if (nodeEnv === "testing") {
  // For testing: simple file logging to tests/logs directory
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");

  transports.push(
    new winston.transports.File({
      filename: path.join(logsDir, `backend-test-${timestamp}.log`),
      format: testingFormat,
    }),
  );

  // Separate error log for testing
  transports.push(
    new winston.transports.File({
      filename: path.join(logsDir, `backend-test-errors-${timestamp}.log`),
      level: "error",
      format: testingFormat,
    }),
  );
} else if (nodeEnv === "production") {
  // Production: rotating logs with JSON format
  transports.push(
    new DailyRotateFile({
      filename: path.join(logsDir, "app-%DATE%.log"),
      datePattern: "YYYY-MM-DD",
      maxSize: "20m",
      maxFiles: "14d",
      format: productionFormat,
    }),
  );

  // Separate error log with rotation
  transports.push(
    new DailyRotateFile({
      filename: path.join(logsDir, "error-%DATE%.log"),
      datePattern: "YYYY-MM-DD",
      maxSize: "20m",
      maxFiles: "30d",
      level: "error",
      format: productionFormat,
    }),
  );
} else {
  // Development: simple file logging
  transports.push(
    new winston.transports.File({
      filename: path.join(logsDir, "app.log"),
      format: developmentFormat,
    }),
  );

  transports.push(
    new winston.transports.File({
      filename: path.join(logsDir, "error.log"),
      level: "error",
      format: developmentFormat,
    }),
  );
}

// Create the logger
const logger = winston.createLogger({
  level: logLevel,
  transports,
  // Don't exit on handled exceptions
  exitOnError: false,
  // Handle uncaught exceptions and rejections
  exceptionHandlers:
    nodeEnv === "production"
      ? [
          new winston.transports.File({
            filename: path.join(logsDir, "exceptions.log"),
            format: productionFormat,
          }),
        ]
      : undefined,
  rejectionHandlers:
    nodeEnv === "production"
      ? [
          new winston.transports.File({
            filename: path.join(logsDir, "rejections.log"),
            format: productionFormat,
          }),
        ]
      : undefined,
});

// Add helpful methods for common logging patterns
export const log = {
  // Standard log levels
  error: (message: string, meta?: any) => logger.error(message, meta),
  warn: (message: string, meta?: any) => logger.warn(message, meta),
  info: (message: string, meta?: any) => logger.info(message, meta),
  debug: (message: string, meta?: any) => logger.debug(message, meta),
  verbose: (message: string, meta?: any) => logger.verbose(message, meta),

  // Convenience methods for common patterns
  startup: (message: string, meta?: any) => logger.info(`🚀 ${message}`, meta),
  success: (message: string, meta?: any) => logger.info(`✅ ${message}`, meta),
  warning: (message: string, meta?: any) => logger.warn(`⚠️ ${message}`, meta),
  failure: (message: string, meta?: any) => logger.error(`❌ ${message}`, meta),

  // HTTP request logging
  request: (method: string, url: string, statusCode?: number, meta?: any) => {
    const level = statusCode && statusCode >= 400 ? "warn" : "info";
    logger[level](`${method} ${url}${statusCode ? ` - ${statusCode}` : ""}`, meta);
  },

  // Database operation logging
  db: (operation: string, collection: string, meta?: any) => {
    logger.debug(`DB ${operation}: ${collection}`, meta);
  },

  // Authentication logging
  auth: (action: string, username?: string, meta?: any) => {
    logger.info(`Auth ${action}${username ? ` for ${username}` : ""}`, meta);
  },
};

// Export the raw winston logger for advanced usage
export { logger };

// Export log level checking functions for performance
export const isDebugEnabled = () => logger.isDebugEnabled();
export const isVerboseEnabled = () => logger.isVerboseEnabled();

// Log the logger initialization
logger.info(`Logger initialized - Level: ${logLevel}, Environment: ${nodeEnv}, Logs Directory: ${logsDir}`);

export default log;
