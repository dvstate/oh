/**
 * Browser-compatible logging service for the Odyssey Health Manager frontend
 *
 * Features:
 * - Environment-aware log levels
 * - Structured logging with metadata
 * - Error stack trace capture
 * - API request/response logging
 * - Performance monitoring
 * - Production-safe (no sensitive data)
 * - Minimal bundle impact
 */

// Log levels (matching winston levels)
export enum LogLevel {
  ERROR = 0,
  WARN = 1,
  INFO = 2,
  DEBUG = 3,
  VERBOSE = 4,
}

// Configuration based on environment
const getLogConfig = () => {
  const env = import.meta.env.MODE || "development";
  const isDev = env === "development";
  const isTest = env === "test";
  const isProd = env === "production";

  return {
    level: isProd ? LogLevel.WARN : isDev ? LogLevel.DEBUG : LogLevel.INFO,
    enableConsole: !isProd || import.meta.env.VITE_ENABLE_CONSOLE_LOGS === "true",
    enableStructured: isDev || isTest,
    enablePerformance: isDev,
    environment: env,
  };
};

const config = getLogConfig();

// Color coding for different log levels (development only)
const colors = {
  [LogLevel.ERROR]: "#ff4444",
  [LogLevel.WARN]: "#ffaa00",
  [LogLevel.INFO]: "#0088ff",
  [LogLevel.DEBUG]: "#888888",
  [LogLevel.VERBOSE]: "#666666",
};

// Log level names
const levelNames = {
  [LogLevel.ERROR]: "ERROR",
  [LogLevel.WARN]: "WARN",
  [LogLevel.INFO]: "INFO",
  [LogLevel.DEBUG]: "DEBUG",
  [LogLevel.VERBOSE]: "VERBOSE",
};

interface LogMetadata {
  [key: string]: any;
}

interface LogEntry {
  timestamp: string;
  level: string;
  message: string;
  metadata?: LogMetadata;
  stack?: string;
  url?: string;
  userAgent?: string;
}

class BrowserLogger {
  private shouldLog(level: LogLevel): boolean {
    return level <= config.level && config.enableConsole;
  }

  private formatMessage(level: LogLevel, message: string, metadata?: LogMetadata): string {
    const timestamp = new Date().toISOString();
    const levelName = levelNames[level];

    if (config.enableStructured) {
      return `${timestamp} [${levelName}]: ${message}`;
    }

    return `[${levelName}] ${message}`;
  }

  private createLogEntry(level: LogLevel, message: string, metadata?: LogMetadata, error?: Error): LogEntry {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: levelNames[level],
      message,
      url: window.location.href,
      userAgent: navigator.userAgent,
    };

    if (metadata && Object.keys(metadata).length > 0) {
      entry.metadata = metadata;
    }

    if (error && error.stack) {
      entry.stack = error.stack;
    }

    return entry;
  }

  private logToConsole(level: LogLevel, message: string, metadata?: LogMetadata, error?: Error): void {
    if (!this.shouldLog(level)) return;

    const formattedMessage = this.formatMessage(level, message, metadata);
    const color = colors[level];

    // Choose appropriate console method
    const consoleMethod =
      level === LogLevel.ERROR
        ? "error"
        : level === LogLevel.WARN
          ? "warn"
          : level === LogLevel.DEBUG
            ? "debug"
            : "log";

    if (config.enableStructured && (metadata || error)) {
      // Structured logging with metadata
      console.group(`%c${formattedMessage}`, `color: ${color}; font-weight: bold;`);

      if (metadata) {
        console.log("Metadata:", metadata);
      }

      if (error) {
        console.error("Error:", error);
      }

      console.groupEnd();
    } else {
      // Simple logging
      console[consoleMethod](`%c${formattedMessage}`, `color: ${color}; font-weight: bold;`);

      if (metadata) {
        console[consoleMethod]("Metadata:", metadata);
      }

      if (error) {
        console.error("Error:", error);
      }
    }
  }

  // Core logging methods
  error(message: string, metadata?: LogMetadata | Error): void {
    const error = metadata instanceof Error ? metadata : undefined;
    const meta = metadata instanceof Error ? undefined : metadata;

    this.logToConsole(LogLevel.ERROR, message, meta, error);

    // In production, if we want to send errors elsewhere...
    if (config.environment === "production" && error) {
      // TODO: Send production errors elsewhere
    }
  }

  warn(message: string, metadata?: LogMetadata): void {
    this.logToConsole(LogLevel.WARN, message, metadata);
  }

  info(message: string, metadata?: LogMetadata): void {
    this.logToConsole(LogLevel.INFO, message, metadata);
  }

  debug(message: string, metadata?: LogMetadata): void {
    this.logToConsole(LogLevel.DEBUG, message, metadata);
  }

  verbose(message: string, metadata?: LogMetadata): void {
    this.logToConsole(LogLevel.VERBOSE, message, metadata);
  }

  // Convenience methods for common patterns (matching backend logger)
  startup(message: string, metadata?: LogMetadata): void {
    this.info(`🚀 ${message}`, metadata);
  }

  success(message: string, metadata?: LogMetadata): void {
    this.info(`✅ ${message}`, metadata);
  }

  warning(message: string, metadata?: LogMetadata): void {
    this.warn(`⚠️ ${message}`, metadata);
  }

  failure(message: string, metadata?: LogMetadata): void {
    this.error(`❌ ${message}`, metadata);
  }

  // API request logging
  request(method: string, url: string, statusCode?: number, metadata?: LogMetadata): void {
    const level = statusCode && statusCode >= 400 ? LogLevel.WARN : LogLevel.INFO;
    const message = `${method} ${url}${statusCode ? ` - ${statusCode}` : ""}`;

    if (level === LogLevel.WARN) {
      this.warn(message, metadata);
    } else {
      this.info(message, metadata);
    }
  }

  // Authentication logging
  auth(action: string, username?: string, metadata?: LogMetadata): void {
    this.info(`Auth ${action}${username ? ` for ${username}` : ""}`, metadata);
  }

  // Component lifecycle logging
  component(action: string, componentName: string, metadata?: LogMetadata): void {
    this.debug(`Component ${action}: ${componentName}`, metadata);
  }

  // User interaction logging
  interaction(action: string, element: string, metadata?: LogMetadata): void {
    this.debug(`User ${action}: ${element}`, metadata);
  }

  // Performance logging
  performance(operation: string, duration: number, metadata?: LogMetadata): void {
    if (!config.enablePerformance) return;

    const level = duration > 1000 ? LogLevel.WARN : LogLevel.DEBUG;
    const message = `Performance: ${operation} took ${duration}ms`;

    if (level === LogLevel.WARN) {
      this.warn(message, metadata);
    } else {
      this.debug(message, metadata);
    }
  }

  // Navigation logging
  navigation(from: string, to: string, metadata?: LogMetadata): void {
    this.debug(`Navigation: ${from} → ${to}`, metadata);
  }

  // WebSocket logging
  websocket(event: string, url: string, metadata?: LogMetadata): void {
    this.debug(`WebSocket ${event}: ${url}`, metadata);
  }

  // State management logging
  state(action: string, storeName: string, metadata?: LogMetadata): void {
    this.debug(`State ${action}: ${storeName}`, metadata);
  }

  // Utility methods
  isDebugEnabled(): boolean {
    return this.shouldLog(LogLevel.DEBUG);
  }

  isVerboseEnabled(): boolean {
    return this.shouldLog(LogLevel.VERBOSE);
  }

  getConfig() {
    return { ...config };
  }
}

// Create singleton instance
const logger = new BrowserLogger();

// Log initialization
logger.startup(`Frontend logger initialized - Level: ${levelNames[config.level]}, Environment: ${config.environment}`);

// Export both the instance and the class
export { BrowserLogger };
export default logger;
