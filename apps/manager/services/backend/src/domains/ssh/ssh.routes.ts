/**
 * SSH Routes
 * WebSocket endpoint for SSH terminal connections
 * Requires Admin privileges for access
 */

import { Router, Request, Response } from "express";
import { WebSocketServer, WebSocket } from "ws";
import type { Server } from "http";
import type { IncomingMessage } from "http";
import { verifyToken } from "../../helpers/jwt.js";
import { getSSHService, cleanupSSHService } from "./ssh.service.js";
import log from "../../services/logger.js";
import type { SSHClientMessage, SSHServerMessage, SSHConnectionParams } from "@odyssey/shared";

const router: Router = Router();

// Store WebSocket server instance for cleanup
let wss: WebSocketServer | null = null;

/**
 * Validate SSH connection parameters from query string
 */
function parseConnectionParams(query: Record<string, string | undefined>): SSHConnectionParams | null {
  const server = query.server;
  const port = parseInt(query.port || "22", 10);
  const username = query.username;

  if (!server || !username) {
    return null;
  }

  // Basic server address validation (IP or hostname)
  const serverPattern = /^[a-zA-Z0-9]([a-zA-Z0-9\-\.]*[a-zA-Z0-9])?$/;
  if (!serverPattern.test(server) && !/^\d{1,3}(\.\d{1,3}){3}$/.test(server)) {
    return null;
  }

  // Port validation
  if (isNaN(port) || port < 1 || port > 65535) {
    return null;
  }

  return { server, port, username };
}

/**
 * Send typed message to WebSocket client
 */
function sendMessage(ws: WebSocket, message: SSHServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

/**
 * Initialize WebSocket server for SSH connections
 * This should be called from server.ts with the HTTP server instance
 */
export function initializeSSHWebSocket(server: Server): void {
  wss = new WebSocketServer({
    server,
    path: "/api/ssh/ws",
  });

  log.info("SSH WebSocket server initialized on /api/ssh/ws");

  wss.on("connection", async (ws: WebSocket, req: IncomingMessage) => {
    const url = new URL(req.url || "", `http://${req.headers.host}`);
    const query: Record<string, string | undefined> = {};

    // Parse query parameters
    url.searchParams.forEach((value, key) => {
      query[key] = value;
    });

    const token = query.token;
    const clientIp = req.socket.remoteAddress || "unknown";

    log.info("SSH WebSocket connection attempt", {
      clientIp,
      hasToken: !!token,
      server: query.server,
      port: query.port,
      username: query.username,
    });

    // Validate JWT token
    if (!token) {
      log.warn("SSH connection rejected: Missing authentication token", { clientIp });
      sendMessage(ws, { type: "error", error: "Authentication required" });
      ws.close(4001, "Authentication required");
      return;
    }

    let decoded;
    try {
      // verifyToken is async
      decoded = await verifyToken(token);
    } catch (error) {
      log.warn("SSH connection rejected: Invalid token", {
        clientIp,
        error: error instanceof Error ? error.message : "Unknown error",
      });
      sendMessage(ws, { type: "error", error: "Invalid authentication token" });
      ws.close(4001, "Invalid authentication token");
      return;
    }

    // JWT uses snake_case: user_group and sub (username)
    const userGroup = decoded.user_group;
    const username = decoded.sub;

    // Check for Admin role
    if (userGroup !== "Admin") {
      log.warn("SSH connection rejected: Insufficient privileges", {
        clientIp,
        username,
        userGroup,
      });
      sendMessage(ws, { type: "error", error: "Admin privileges required for SSH access" });
      ws.close(4003, "Admin privileges required");
      return;
    }

    // Parse connection parameters
    const params = parseConnectionParams(query);
    if (!params) {
      log.warn("SSH connection rejected: Invalid parameters", {
        clientIp,
        username,
        query,
      });
      sendMessage(ws, {
        type: "error",
        error: "Invalid connection parameters. Required: server, username. Optional: port (default 22)",
      });
      ws.close(4000, "Invalid parameters");
      return;
    }

    const sshService = getSSHService();

    // Check session limit (use username as userId since JWT doesn't have separate userId)
    if (sshService.hasReachedMaxSessions(username)) {
      log.warn("SSH connection rejected: Session limit reached", {
        clientIp,
        username,
      });
      sendMessage(ws, { type: "error", error: "Maximum concurrent SSH sessions reached" });
      ws.close(4029, "Session limit reached");
      return;
    }

    // Create SSH session (using username for both userId and username since JWT only has sub)
    const sessionId = sshService.createSession(username, username, params, (message) => sendMessage(ws, message));

    log.info("SSH session created via WebSocket", {
      sessionId,
      username,
      targetServer: params.server,
      targetPort: params.port,
      sshUsername: params.username,
      clientIp,
    });

    // Send initial status
    sendMessage(ws, {
      type: "status",
      status: "connecting",
      message: "Session created. Send password to authenticate.",
    });

    // Handle incoming messages
    ws.on("message", (data: Buffer) => {
      try {
        const message = JSON.parse(data.toString()) as SSHClientMessage;

        // Log message type (not content for security)
        log.debug("SSH WebSocket message received", {
          sessionId,
          type: message.type,
        });

        sshService.handleMessage(sessionId, message);
      } catch (error) {
        log.error("Failed to parse SSH WebSocket message", {
          sessionId,
          error: error instanceof Error ? error.message : "Unknown error",
        });
        sendMessage(ws, { type: "error", error: "Invalid message format" });
      }
    });

    // Handle WebSocket close
    ws.on("close", (code: number, reason: Buffer) => {
      log.info("SSH WebSocket connection closed", {
        sessionId,
        code,
        reason: reason.toString() || "No reason provided",
      });
      sshService.disconnect(sessionId);
    });

    // Handle WebSocket errors
    ws.on("error", (error: Error) => {
      log.error("SSH WebSocket error", {
        sessionId,
        error: error.message,
      });
      sshService.disconnect(sessionId);
    });
  });

  wss.on("error", (error: Error) => {
    log.error("SSH WebSocket server error", { error: error.message });
  });
}

/**
 * Cleanup WebSocket server (for graceful shutdown)
 */
export function cleanupSSHWebSocket(): void {
  if (wss) {
    // Close all connections
    wss.clients.forEach((client: WebSocket) => {
      client.close(1001, "Server shutting down");
    });

    wss.close((err?: Error) => {
      if (err) {
        log.error("Error closing SSH WebSocket server", { error: err.message });
      } else {
        log.info("SSH WebSocket server closed");
      }
    });

    wss = null;
  }

  // Cleanup SSH service
  cleanupSSHService();
}

/**
 * REST endpoint to get current user's SSH sessions (for admin dashboard)
 */
router.get("/sessions", async (req: Request, res: Response) => {
  // This endpoint requires authentication (handled by middleware in app.ts)
  // The user info is attached to req by auth middleware
  const user = (req as Request & { user?: { sub: string } }).user;

  if (!user?.sub) {
    return res.status(401).json({ error: "Authentication required" });
  }

  const sshService = getSSHService();
  const sessions = sshService.getUserSessions(user.sub);

  return res.json({
    sessions: sessions.map((s) => ({
      id: s.id,
      targetServer: s.targetServer,
      targetPort: s.targetPort,
      sshUsername: s.sshUsername,
      status: s.status,
      createdAt: s.createdAt,
      lastActivityAt: s.lastActivityAt,
    })),
  });
});

export default router;
