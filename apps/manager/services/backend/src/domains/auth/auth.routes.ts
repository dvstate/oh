import express, { Router, Request, Response } from "express";
import { AuthController } from "./auth.controller.js";
import { authenticate, authorize } from "../../middleware/auth.js";
import { UserGroupSchema } from "@odyssey/shared/auth";

const router: Router = express.Router();

// Lazy initialization of controller
let authController: AuthController | null = null;
const getAuthController = (): AuthController => {
  if (!authController) {
    authController = new AuthController();
  }
  return authController;
};

// Public routes
router.post("/register", (req: Request, res: Response) => getAuthController().register(req, res));
router.post("/login", (req: Request, res: Response) => getAuthController().login(req, res));

// Protected routes
router.post("/logout", authenticate, (req: Request, res: Response) => getAuthController().logout(req, res));
router.get("/me", authenticate, (req: Request, res: Response) => getAuthController().getCurrentUser(req, res));
router.get("/public-key", authenticate, (req: Request, res: Response) => getAuthController().getPublicKey(req, res));
router.get("/issuer-id", authenticate, (req: Request, res: Response) => getAuthController().getIssuerId(req, res));
router.post("/refresh-token", authenticate, (req: Request, res: Response) =>
  getAuthController().refreshToken(req, res),
);

// Admin-only routes
router.get("/users", authenticate, authorize(UserGroupSchema.enum.Admin), (req: Request, res: Response) =>
  getAuthController().getAllUsers(req, res),
);
router.post("/users", authenticate, authorize(UserGroupSchema.enum.Admin), (req: Request, res: Response) =>
  getAuthController().createUser(req, res),
);
router.put(
  "/users/:username/group",
  authenticate,
  authorize(UserGroupSchema.enum.Admin),
  (req: Request, res: Response) => getAuthController().updateUserGroup(req, res),
);
router.put(
  "/users/:username/password",
  authenticate,
  authorize(UserGroupSchema.enum.Admin),
  (req: Request, res: Response) => getAuthController().resetUserPassword(req, res),
);
router.delete("/users/:username", authenticate, authorize(UserGroupSchema.enum.Admin), (req: Request, res: Response) =>
  getAuthController().deleteUser(req, res),
);

// Manager configuration endpoint (Admin only)
router.get("/manager-config", authenticate, authorize(UserGroupSchema.enum.Admin), (req: Request, res: Response) =>
  getAuthController().getManagerConfig(req, res),
);

export default router;
