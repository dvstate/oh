import express, { Router, Request, Response, NextFunction } from "express";
import { getConfig, getLogFile } from "./devtools.controller.js";
import { sendError } from "../../helpers/response.js";

const router: Router = express.Router();

/**
 * Middleware to ensure devtools endpoints are only available in development mode
 */
const developmentOnly = (_req: Request, res: Response, next: NextFunction): void => {
  const currentEnv = process.env.NODE_ENV || "development";

  if (currentEnv !== "development") {
    sendError(res, "Devtools endpoints are only available in development mode", 404);
    return;
  }

  next();
};

// Apply development-only middleware to all devtools routes
router.use(developmentOnly);

// GET /devtools/config - Get comprehensive configuration information
router.get("/config", getConfig);

// GET /devtools/log - Get current log file contents for debugging
router.get("/log", getLogFile);

export default router;
