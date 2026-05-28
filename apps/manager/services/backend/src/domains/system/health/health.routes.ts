import express, { Router } from "express";
import { getHealth } from "./health.controller.js";

const router: Router = express.Router();

// GET /system/health - Get system health status
router.get("/", getHealth);

export default router;
