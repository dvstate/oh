/**
 * SSH Service
 * Manages SSH connections and session lifecycle for web-based terminal access
 */

import { Client, ClientChannel } from "ssh2";
import { randomUUID } from "crypto";
import log from "../../services/logger.js";
import type {
  SSHConnectionParams,
  SSHSession,
  SSHServiceConfig,
  SSHConnectionStatus,
  SSHServerMessage,
  SSHClientMessage,
} from "@odyssey/shared";
import { DEFAULT_SSH_CONFIG } from "@odyssey/shared";

/**
 * Callback type for sending messages to WebSocket client
 */
type SendMessageCallback = (message: SSHServerMessage) => void;

/**
 * Active SSH connection with associated stream and metadata
 */
interface ActiveConnection {
  session: SSHSession;
  client: Client;
  stream: ClientChannel | null;
  sendMessage: SendMessageCallback;
  idleTimer: NodeJS.Timeout | null;
}

/**
 * SSH Service class for managing SSH connections
 */
export class SSHService {
  private connections: Map<string, ActiveConnection> = new Map();
  private config: SSHServiceConfig;

  constructor(config: Partial<SSHServiceConfig> = {}) {
    this.config = { ...DEFAULT_SSH_CONFIG, ...config };
  }

  /**
   * Create a new SSH session and return the session ID
   */
  createSession(
    userId: string,
    username: string,
    params: SSHConnectionParams,
    sendMessage: SendMessageCallback,
  ): string {
    const sessionId = randomUUID();

    const session: SSHSession = {
      id: sessionId,
      userId,
      username,
      targetServer: params.server,
      targetPort: params.port,
      sshUsername: params.username,
      status: "connecting",
      createdAt: new Date(),
      lastActivityAt: new Date(),
    };

    const client = new Client();

    const connection: ActiveConnection = {
      session,
      client,
      stream: null,
      sendMessage,
      idleTimer: null,
    };

    this.connections.set(sessionId, connection);

    log.info("SSH session created", {
      sessionId,
      userId,
      username,
      targetServer: params.server,
      targetPort: params.port,
      sshUsername: params.username,
    });

    return sessionId;
  }

  /**
   * Connect to SSH server and authenticate with password
   */
  async connect(sessionId: string, password: string): Promise<void> {
    const connection = this.connections.get(sessionId);
    if (!connection) {
      throw new Error("Session not found");
    }

    const { session, client, sendMessage } = connection;

    return new Promise((resolve, reject) => {
      // Set connection timeout
      const timeoutId = setTimeout(() => {
        client.end();
        reject(new Error("Connection timeout"));
      }, this.config.connectionTimeout);

      // Handle successful connection
      client.on("ready", () => {
        clearTimeout(timeoutId);
        this.updateSessionStatus(sessionId, "authenticating");
        sendMessage({ type: "status", status: "authenticating", message: "Opening terminal shell..." });

        // Request a pseudo-terminal shell
        client.shell({ term: "xterm-256color" }, (err, stream) => {
          if (err) {
            log.error("Failed to open SSH shell", {
              sessionId,
              error: err.message,
            });
            sendMessage({ type: "error", error: `Failed to open shell: ${err.message}` });
            this.disconnect(sessionId);
            reject(err);
            return;
          }

          connection.stream = stream;
          this.updateSessionStatus(sessionId, "ready");
          sendMessage({ type: "status", status: "ready", message: "Connected" });

          // Start idle timeout
          this.resetIdleTimer(sessionId);

          // Handle data from SSH server
          stream.on("data", (data: Buffer) => {
            this.updateActivity(sessionId);
            sendMessage({ type: "data", data: data.toString("utf8") });
          });

          // Handle stderr from SSH server
          stream.stderr.on("data", (data: Buffer) => {
            this.updateActivity(sessionId);
            sendMessage({ type: "data", data: data.toString("utf8") });
          });

          // Handle stream close
          stream.on("close", () => {
            log.info("SSH stream closed", { sessionId });
            this.disconnect(sessionId);
          });

          // Handle stream errors
          stream.on("error", (err: Error) => {
            log.error("SSH stream error", { sessionId, error: err.message });
            sendMessage({ type: "error", error: `Stream error: ${err.message}` });
            this.disconnect(sessionId);
          });

          log.info("SSH shell opened successfully", {
            sessionId,
            targetServer: session.targetServer,
          });

          resolve();
        });
      });

      // Handle connection errors
      client.on("error", (err) => {
        clearTimeout(timeoutId);
        log.error("SSH connection error", {
          sessionId,
          error: err.message,
          targetServer: session.targetServer,
        });
        sendMessage({ type: "error", error: `Connection error: ${err.message}` });
        this.updateSessionStatus(sessionId, "disconnected");
        reject(err);
      });

      // Handle connection close
      client.on("close", () => {
        log.info("SSH connection closed", { sessionId });
        this.updateSessionStatus(sessionId, "disconnected");
        sendMessage({ type: "status", status: "disconnected", message: "Connection closed" });
      });

      // Handle keyboard-interactive authentication (some servers require this)
      client.on("keyboard-interactive", (_name, _instructions, _instructionsLang, prompts, finish) => {
        // Respond to all prompts with the password
        const responses = prompts.map(() => password);
        finish(responses);
      });

      // Update status and initiate connection
      sendMessage({ type: "status", status: "connecting", message: `Connecting to ${session.targetServer}...` });

      client.connect({
        host: session.targetServer,
        port: session.targetPort,
        username: session.sshUsername,
        password: password,
        readyTimeout: this.config.connectionTimeout,
        // Allow keyboard-interactive authentication
        tryKeyboard: true,
        // Algorithms configuration for broader compatibility
        algorithms: {
          kex: [
            "curve25519-sha256",
            "curve25519-sha256@libssh.org",
            "ecdh-sha2-nistp256",
            "ecdh-sha2-nistp384",
            "ecdh-sha2-nistp521",
            "diffie-hellman-group-exchange-sha256",
            "diffie-hellman-group14-sha256",
            "diffie-hellman-group14-sha1",
          ],
          cipher: [
            "aes128-ctr",
            "aes192-ctr",
            "aes256-ctr",
            "aes128-gcm",
            "aes128-gcm@openssh.com",
            "aes256-gcm",
            "aes256-gcm@openssh.com",
          ],
          serverHostKey: [
            "ssh-ed25519",
            "ecdsa-sha2-nistp256",
            "ecdsa-sha2-nistp384",
            "ecdsa-sha2-nistp521",
            "rsa-sha2-512",
            "rsa-sha2-256",
            "ssh-rsa",
          ],
          hmac: ["hmac-sha2-256", "hmac-sha2-512", "hmac-sha1"],
        },
      });
    });
  }

  /**
   * Send data to the SSH server (terminal input)
   */
  sendData(sessionId: string, data: string): void {
    const connection = this.connections.get(sessionId);
    if (!connection || !connection.stream) {
      throw new Error("Session not found or not connected");
    }

    this.updateActivity(sessionId);
    connection.stream.write(data);
  }

  /**
   * Resize the terminal
   */
  resize(sessionId: string, cols: number, rows: number): void {
    const connection = this.connections.get(sessionId);
    if (!connection || !connection.stream) {
      return; // Silently ignore if not connected
    }

    this.updateActivity(sessionId);
    connection.stream.setWindow(rows, cols, 0, 0);

    log.debug("SSH terminal resized", { sessionId, cols, rows });
  }

  /**
   * Disconnect and cleanup SSH session
   */
  disconnect(sessionId: string): void {
    const connection = this.connections.get(sessionId);
    if (!connection) {
      return;
    }

    // Clear idle timer
    if (connection.idleTimer) {
      clearTimeout(connection.idleTimer);
    }

    // Close stream if open
    if (connection.stream) {
      try {
        connection.stream.close();
      } catch {
        // Ignore errors during cleanup
      }
    }

    // End SSH client connection
    try {
      connection.client.end();
    } catch {
      // Ignore errors during cleanup
    }

    // Remove from active connections
    this.connections.delete(sessionId);

    log.info("SSH session disconnected and cleaned up", {
      sessionId,
      targetServer: connection.session.targetServer,
    });
  }

  /**
   * Handle incoming WebSocket message
   */
  handleMessage(sessionId: string, message: SSHClientMessage): void {
    switch (message.type) {
      case "auth":
        this.connect(sessionId, message.password).catch((err) => {
          log.error("SSH authentication failed", { sessionId, error: err.message });
        });
        break;

      case "data":
        this.sendData(sessionId, message.data);
        break;

      case "resize":
        this.resize(sessionId, message.cols, message.rows);
        break;

      default:
        log.warn("Unknown SSH message type", { sessionId, message });
    }
  }

  /**
   * Get session by ID
   */
  getSession(sessionId: string): SSHSession | undefined {
    return this.connections.get(sessionId)?.session;
  }

  /**
   * Get all active sessions for a user
   */
  getUserSessions(userId: string): SSHSession[] {
    const sessions: SSHSession[] = [];
    for (const connection of this.connections.values()) {
      if (connection.session.userId === userId) {
        sessions.push(connection.session);
      }
    }
    return sessions;
  }

  /**
   * Check if user has reached maximum sessions
   */
  hasReachedMaxSessions(userId: string): boolean {
    return this.getUserSessions(userId).length >= this.config.maxSessions;
  }

  /**
   * Update session status
   */
  private updateSessionStatus(sessionId: string, status: SSHConnectionStatus): void {
    const connection = this.connections.get(sessionId);
    if (connection) {
      connection.session.status = status;
    }
  }

  /**
   * Update last activity timestamp
   */
  private updateActivity(sessionId: string): void {
    const connection = this.connections.get(sessionId);
    if (connection) {
      connection.session.lastActivityAt = new Date();
      this.resetIdleTimer(sessionId);
    }
  }

  /**
   * Reset idle timeout timer
   */
  private resetIdleTimer(sessionId: string): void {
    const connection = this.connections.get(sessionId);
    if (!connection) {
      return;
    }

    // Clear existing timer
    if (connection.idleTimer) {
      clearTimeout(connection.idleTimer);
    }

    // Set new timer
    connection.idleTimer = setTimeout(() => {
      log.info("SSH session idle timeout", { sessionId });
      connection.sendMessage({
        type: "error",
        error: "Session disconnected due to inactivity",
      });
      this.disconnect(sessionId);
    }, this.config.idleTimeout);
  }

  /**
   * Cleanup all sessions (for graceful shutdown)
   */
  cleanup(): void {
    log.info("Cleaning up all SSH sessions", { count: this.connections.size });

    for (const sessionId of this.connections.keys()) {
      this.disconnect(sessionId);
    }
  }
}

// Singleton instance
let sshServiceInstance: SSHService | null = null;

/**
 * Get or create SSH service instance
 */
export function getSSHService(): SSHService {
  if (!sshServiceInstance) {
    sshServiceInstance = new SSHService();
  }
  return sshServiceInstance;
}

/**
 * Cleanup SSH service (for graceful shutdown)
 */
export function cleanupSSHService(): void {
  if (sshServiceInstance) {
    sshServiceInstance.cleanup();
    sshServiceInstance = null;
  }
}
