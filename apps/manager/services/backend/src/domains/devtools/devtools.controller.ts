import { Request, Response } from "express";
import { fileURLToPath } from "url";
import path from "path";
import fs from "fs";
import config from "../../config/index.js";
import { sendSuccess, sendError } from "../../helpers/response.js";
import log from "../../services/logger.js";

// Get __dirname equivalent in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Get comprehensive configuration information for debugging
 * Only available in development mode
 */
export const getConfig = (_req: Request, res: Response): void => {
  try {
    // Get all environment variables
    const environmentVariables = { ...process.env };

    // Determine config file paths
    const backendRoot = path.resolve(__dirname, "..", "..", "..");
    const configFiles = {
      development: path.join(backendRoot, ".env.development"),
      testing: path.join(backendRoot, ".env.testing"),
      production: path.join(backendRoot, ".env.production"),
    };

    // Check which config files exist and get their stats
    const configFileStatus: Record<string, any> = {};
    Object.entries(configFiles).forEach(([env, filePath]) => {
      try {
        const stats = fs.statSync(filePath);
        configFileStatus[env] = {
          path: filePath,
          exists: true,
          lastModified: stats.mtime.toISOString(),
          size: stats.size,
        };
      } catch (error) {
        configFileStatus[env] = {
          path: filePath,
          exists: false,
          error: "File not found",
        };
      }
    });

    // Determine which config file was loaded
    const currentEnv = process.env.NODE_ENV || "development";
    const loadedConfigFile = currentEnv === "testing" ? ".env.testing" : ".env.development";

    // Validate configuration
    const validation = validateConfiguration();

    // Get runtime information
    const runtimeInfo = {
      nodeVersion: process.version,
      platform: process.platform,
      architecture: process.arch,
      processId: process.pid,
      uptime: process.uptime(),
      memoryUsage: process.memoryUsage(),
      workingDirectory: process.cwd(),
      execPath: process.execPath,
      argv: process.argv,
    };

    // Build comprehensive response
    const debugInfo = {
      timestamp: new Date().toISOString(),
      environment: currentEnv,
      service: config.app.name,
      version: config.app.version,

      // Complete configuration object
      config: config,

      // All environment variables
      environmentVariables: environmentVariables,

      // Configuration file information
      configFiles: {
        loaded: loadedConfigFile,
        available: configFileStatus,
        loadOrder: [
          "Default values in config/index.ts",
          `Environment file: ${loadedConfigFile}`,
          "Process environment variables (highest priority)",
        ],
      },

      // Configuration validation status
      validation: validation,

      // Runtime information
      runtime: runtimeInfo,

      // Additional debugging context
      debugging: {
        configLoadPath: path.resolve(__dirname, "..", "..", "config", "index.ts"),
        backendRoot: backendRoot,
        currentWorkingDirectory: process.cwd(),
        environmentFileResolution: {
          NODE_ENV: process.env.NODE_ENV,
          resolvedFile: loadedConfigFile,
          searchPaths: Object.values(configFiles),
        },
      },
    };

    sendSuccess(res, debugInfo);
  } catch (error) {
    log.error("Error generating config debug info:", error);
    sendError(res, "Failed to generate configuration debug information", 500);
  }
};

/**
 * Get current log file contents for debugging
 * Only available in development mode
 */
export const getLogFile = (req: Request, res: Response): void => {
  try {
    const nodeEnv = process.env.NODE_ENV || "development";
    const logsDir =
      nodeEnv === "testing" ? path.join(process.cwd(), "tests", "logs") : path.join(process.cwd(), "logs");

    // Determine log file path based on environment and type
    const logType = (req.query.type as string) || "app";
    let logFilePath: string;

    if (nodeEnv === "testing") {
      // For testing, find the most recent log file
      try {
        const files = fs.readdirSync(logsDir);
        const logFiles = files.filter((f) => f.startsWith(`backend-test${logType === "error" ? "-errors" : ""}-`));
        if (logFiles.length === 0) {
          res.setHeader("Content-Type", "text/plain");
          res.send(`No ${logType} log files found in ${logsDir}\n\nAvailable files: ${files.join(", ")}`);
          return;
        }
        // Get the most recent log file
        logFiles.sort().reverse();
        logFilePath = path.join(logsDir, logFiles[0]!); // Safe because we checked length > 0 above
      } catch (error) {
        res.setHeader("Content-Type", "text/plain");
        res.send(`Error reading logs directory: ${logsDir}\n\nError: ${error}`);
        return;
      }
    } else if (nodeEnv === "production") {
      // For production, use current date pattern
      const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
      logFilePath = path.join(logsDir, `${logType === "error" ? "error" : "app"}-${today}.log`);
    } else {
      // Development
      logFilePath = path.join(logsDir, `${logType === "error" ? "error" : "app"}.log`);
    }

    // Check if log file exists
    if (!fs.existsSync(logFilePath)) {
      res.setHeader("Content-Type", "text/plain");
      res.send(
        `Log file not found: ${logFilePath}\n\nLogs directory: ${logsDir}\nEnvironment: ${nodeEnv}\nLog type: ${logType}`,
      );
      return;
    }

    // Read log file with optional tail functionality
    const lines = req.query.lines ? parseInt(req.query.lines as string, 10) : undefined;
    let logContent: string;

    if (lines && lines > 0) {
      // Read last N lines
      const fileContent = fs.readFileSync(logFilePath, "utf8");
      const allLines = fileContent.split("\n");
      const tailLines = allLines.slice(-lines);
      logContent = tailLines.join("\n");
    } else {
      // Read entire file
      logContent = fs.readFileSync(logFilePath, "utf8");
    }

    // Set headers for better browser display
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("X-Log-File-Path", logFilePath);
    res.setHeader("X-Log-Environment", nodeEnv);
    res.setHeader("X-Log-Type", logType);

    // Add helpful header information
    const stats = fs.statSync(logFilePath);
    const headerInfo = [
      `=== Backend Log File ===`,
      `File: ${logFilePath}`,
      `Environment: ${nodeEnv}`,
      `Type: ${logType}`,
      `Size: ${(stats.size / 1024).toFixed(2)} KB`,
      `Last Modified: ${stats.mtime.toISOString()}`,
      `Lines Shown: ${lines ? `Last ${lines}` : "All"}`,
      `=========================\n`,
    ].join("\n");

    res.send(headerInfo + logContent);
  } catch (error) {
    log.error("Error reading log file:", error);
    sendError(res, `Failed to read log file: ${error}`, 500);
  }
};

/**
 * Validate current configuration and return status
 */
function validateConfiguration() {
  const warnings: string[] = [];
  const errors: string[] = [];
  const missing: string[] = [];

  // Check for common configuration issues
  if (!process.env.JWT_SECRET && !process.env.JWT_PRIVATE_KEY) {
    warnings.push("No JWT_SECRET or JWT_PRIVATE_KEY found - using default (insecure for production)");
  }

  if (config.isDevelopment && !process.env.REDIS_HOST) {
    warnings.push("REDIS_HOST not specified, using default 'localhost'");
  }

  if (config.auth.allowUserSignup && config.isProduction) {
    warnings.push("User signup is enabled in production environment");
  }

  if (config.server.port === 3000 && config.isProduction) {
    warnings.push("Using default port 3000 in production");
  }

  // Check for missing optional but recommended variables
  const recommendedVars = [
    "CORS_ORIGIN",
    "RATE_LIMIT_WINDOW_MS",
    "RATE_LIMIT_MAX",
    "JWT_EXPIRATION_HOURS",
    "BCRYPT_ROUNDS",
  ];

  recommendedVars.forEach((varName) => {
    if (!process.env[varName]) {
      missing.push(`${varName} (using default value)`);
    }
  });

  return {
    status: errors.length > 0 ? "error" : warnings.length > 0 ? "warning" : "valid",
    errors: errors,
    warnings: warnings,
    missing: missing,
    summary: `${errors.length} errors, ${warnings.length} warnings, ${missing.length} using defaults`,
  };
}
