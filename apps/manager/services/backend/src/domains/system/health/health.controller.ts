import { Request, Response } from "express";
import config from "../../../config/index.js";
import { sendSuccess } from "../../../helpers/response.js";

/**
 * Get system health status
 */
export const getHealth = (_req: Request, res: Response): void => {
  const healthData = {
    status: "healthy",
    timestamp: new Date().toISOString(),
    service: config.app.name,
    version: config.app.version,
  };

  sendSuccess(res, healthData);
};
