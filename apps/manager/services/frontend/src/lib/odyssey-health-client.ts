import type { HealthCheck, Mission, ServerMission } from "../types";
import type { AuthService } from "./auth-service";
import logger from "./logger";

// Alert types (inline to avoid shared package import issues)
export interface TriggerContributor {
  sensor_id: string;
  field_id: string;
  value: number | string | boolean;
  threshold: string;
  timestamp: string;
}

export interface ActiveAlert {
  alert_id: string;
  name: string;
  severity: "Info" | "Warning" | "Critical" | "Emergency";
  system: string;
  message: string;
  triggered_at: string;
  last_evaluated_at: string;
  trigger_contributors: TriggerContributor[];
  logical_operator: string;
  manager_id: string;
  user_id: string;
  mission_id: string;
}

export interface ActiveAlertWithAck {
  alert: ActiveAlert;
  acknowledged: boolean;
  acknowledged_at: string | null;
}

export interface AlertsResponse {
  alerts: ActiveAlertWithAck[];
  total_count: number;
  unacknowledged_count: number;
}

export interface AcknowledgeResponse {
  success: boolean;
  alert_id: string;
  acknowledged_at: string;
}

export interface AlertSensorData {
  SensorId: string;
  Time: string;
  Tags?: Record<string, string>;
  Fields?: Record<string, number | string | boolean>;
}

export interface AlertEvent {
  event_type: "ACTIVATED" | "DEACTIVATED" | "UPDATED";
  alert: ActiveAlert;
  timestamp: string;
  sensor_data: AlertSensorData | null;
}

export interface AlertStreamCallbacks {
  onConnected?: (managerId: string, userId: string) => void;
  onAlertEvent?: (event: AlertEvent) => void;
  onHeartbeat?: (timestamp: string) => void;
  onError?: (error: string, code: string) => void;
  onDisconnect?: (code: number, reason: string) => void;
}

export interface AlertWebSocketConnection {
  close: () => void;
  isConnected: () => boolean;
  sendPing: () => void;
}

export interface ServerHealthCheck extends HealthCheck {
  serverId: string;
  assignedAt: string;
}

export interface HealthCheckVersionStatus {
  id: string;
  status: "current" | "outdated" | "conflict" | "missing";
  localVersion?: HealthCheck;
  serverVersion?: ServerHealthCheck;
  localHash?: string;
  serverHash?: string;
  localLastModified?: string;
  serverLastModified?: string;
}

export interface HealthCheckSyncResult {
  success: boolean;
  updated: string[];
  failed: string[];
  errors: Record<string, string>;
}

// Rule condition result from health check evaluation
export interface RuleConditionResult {
  sensorId: string;
  fieldId: string;
  tagValues: Record<string, string> | null;
  actualValue: number | string | boolean | null;
  valueTimestamp: string | null;
  measurementType?: "ROLLING_AVERAGE" | "RATE_OF_CHANGE" | "MIN" | "MAX" | "DELTA" | "COUNT" | null;
  measurementWindowSeconds?: number | null;
  measurementRateUnit?: "PER_SECOND" | "PER_MINUTE" | "PER_HOUR" | null;
  sampleCount?: number | null;
  windowStart?: string | null;
  windowEnd?: string | null;
  operator: string;
  expectedValue: number | string | boolean;
  passed: boolean;
}

// Rule result from health check evaluation
export interface RuleResult {
  conditionResults: RuleConditionResult[];
  conditionLogic: string;
  ruleMatched: boolean;
  resultStatus: string;
}

export interface HealthCheckData {
  id: string;
  value: number | boolean | string; // Can be numeric, boolean, or status string (HEALTHY/DEGRADED/WARNING/CRITICAL)
  status: "healthy" | "warning" | "critical" | "unknown";
  timestamp: string;
  sensor_data_timestamp: string;
  ruleEvaluation?: string; // WORST, FIRST_MATCH, etc.
  ruleResults?: RuleResult[];
}

export interface ServerHealthInfo {
  id: string;
  health: {
    status: string;
    messages: string[];
    lastChecked: string;
  };
  missions: Array<{
    user: string;
    manager: string;
    mission: string;
  }>;
}

export interface MissionHealthCheckResponse {
  managerId: string;
  userId: string;
  missionId: string;
  healthChecks: Array<{
    healthCheckId: string;
    prettyName: string;
    prettyDesc: string;
    status: "HEALTHY" | "DEGRADED" | "WARNING" | "CRITICAL" | "UNKNOWN";
    scoredAt: string;
    sensorDataTimestamp: string;
    ruleEvaluation: string;
    ruleResults: Array<{
      conditionResults: Array<{
        sensorId: string;
        fieldId: string;
        tagValues: Record<string, string> | null;
        actualValue: number | string | boolean | null;
        valueTimestamp: string | null;
        measurementType?: "ROLLING_AVERAGE" | "RATE_OF_CHANGE" | "MIN" | "MAX" | "DELTA" | "COUNT" | null;
        measurementWindowSeconds?: number | null;
        measurementRateUnit?: "PER_SECOND" | "PER_MINUTE" | "PER_HOUR" | null;
        sampleCount?: number | null;
        windowStart?: string | null;
        windowEnd?: string | null;
        operator: string;
        expectedValue: number | string | boolean;
        passed: boolean;
      }>;
      conditionLogic: string;
      ruleMatched: boolean;
      resultStatus: string;
    }>;
    managerId: string;
    userId: string;
    missionId: string;
  }>;
  timestamp: string;
}

export class OdysseyHealthClient {
  private baseUrl: string;
  private port: number;
  private authService: AuthService;

  constructor(url: string, port: number, authService: AuthService) {
    this.baseUrl = url.replace(/\/$/, ""); // Remove trailing slash
    this.port = port;
    this.authService = authService;
  }

  private get apiUrl(): string {
    return `${this.baseUrl}:${this.port}`;
  }

  /**
   * Fetch all health checks currently assigned to this server (requires JWT authentication)
   */
  async getHealthChecks(): Promise<ServerHealthCheck[]> {
    try {
      const url = `${this.apiUrl}/health-checks`;
      logger.request("GET", url);
      const response = await this.authService.authenticatedFetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        logger.request("GET", url, response.status, { error: response.statusText });
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      logger.request("GET", url, response.status);
      return Array.isArray(data) ? data : [];
    } catch (error) {
      logger.error("Failed to fetch health checks", { error: error instanceof Error ? error.message : error });
      throw new Error(`Failed to fetch health checks: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  /**
   * Assign a health check to this server (requires JWT authentication)
   */
  async assignHealthCheck(healthCheck: HealthCheck): Promise<void> {
    try {
      const url = `${this.apiUrl}/health-checks`;
      logger.request("POST", url);
      const response = await this.authService.authenticatedFetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(healthCheck),
      });

      if (!response.ok) {
        const errorText = await response.text();
        logger.request("POST", url, response.status, { error: errorText });
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }
      logger.request("POST", url, response.status);
    } catch (error) {
      logger.error("Failed to assign health check", { error: error instanceof Error ? error.message : error });
      throw new Error(`Failed to assign health check: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  /**
   * Remove a health check from this server (requires JWT authentication)
   */
  async removeHealthCheck(healthCheckId: string): Promise<void> {
    try {
      const url = `${this.apiUrl}/health-checks/${healthCheckId}`;
      logger.request("DELETE", url);
      const response = await this.authService.authenticatedFetch(url, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        logger.request("DELETE", url, response.status, { error: errorText });
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }
      logger.request("DELETE", url, response.status);
    } catch (error) {
      logger.error("Failed to remove health check", { error: error instanceof Error ? error.message : error });
      throw new Error(`Failed to remove health check: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  /**
   * Update an existing health check on this server (requires JWT authentication)
   */
  async updateHealthCheck(healthCheck: HealthCheck): Promise<void> {
    try {
      const url = `${this.apiUrl}/health-checks/${healthCheck.id}`;
      logger.request("PUT", url);
      const response = await this.authService.authenticatedFetch(url, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(healthCheck),
      });

      if (!response.ok) {
        const errorText = await response.text();
        logger.request("PUT", url, response.status, { error: errorText });
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }
      logger.request("PUT", url, response.status);
    } catch (error) {
      logger.error("Failed to update health check", { error: error instanceof Error ? error.message : error });
      throw new Error(`Failed to update health check: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  /**
   * Compare local health checks with server health checks to determine version status
   */
  compareHealthCheckVersions(
    localHealthChecks: HealthCheck[],
    serverHealthChecks: ServerHealthCheck[],
  ): HealthCheckVersionStatus[] {
    const results: HealthCheckVersionStatus[] = [];
    const serverMap = new Map(serverHealthChecks.map((hc) => [hc.id, hc]));
    const localMap = new Map(localHealthChecks.map((hc) => [hc.id, hc]));

    // Check all local health checks
    for (const localHC of localHealthChecks) {
      const serverHC = serverMap.get(localHC.id);

      if (!serverHC) {
        // Health check exists locally but not on server
        results.push({
          id: localHC.id,
          status: "missing",
          localVersion: localHC,
          localHash: localHC.hash,
          localLastModified: localHC.lastModified,
        });
      } else {
        // Compare versions
        let status: HealthCheckVersionStatus["status"] = "current";

        if (localHC.hash !== serverHC.hash) {
          // Hashes don't match, determine which is newer
          const localDate = new Date(localHC.lastModified || 0);
          const serverDate = new Date(serverHC.lastModified || 0);

          if (localDate > serverDate) {
            status = "outdated"; // Local is newer, server needs update
          } else if (serverDate > localDate) {
            status = "conflict"; // Server is newer, needs review
          } else {
            // Same date but different hash - treat as conflict
            status = "conflict";
          }
        }

        results.push({
          id: localHC.id,
          status,
          localVersion: localHC,
          serverVersion: serverHC,
          localHash: localHC.hash,
          serverHash: serverHC.hash,
          localLastModified: localHC.lastModified,
          serverLastModified: serverHC.lastModified,
        });
      }
    }

    return results;
  }

  /**
   * Bulk assign multiple health checks to this server
   */
  async bulkAssignHealthChecks(healthChecks: HealthCheck[]): Promise<HealthCheckSyncResult> {
    const result: HealthCheckSyncResult = {
      success: true,
      updated: [],
      failed: [],
      errors: {},
    };

    for (const healthCheck of healthChecks) {
      try {
        await this.assignHealthCheck(healthCheck);
        result.updated.push(healthCheck.id);
      } catch (error) {
        result.success = false;
        result.failed.push(healthCheck.id);
        result.errors[healthCheck.id] = error instanceof Error ? error.message : "Unknown error";
      }
    }

    return result;
  }

  /**
   * Bulk update multiple health checks on this server
   */
  async bulkUpdateHealthChecks(healthChecks: HealthCheck[]): Promise<HealthCheckSyncResult> {
    const result: HealthCheckSyncResult = {
      success: true,
      updated: [],
      failed: [],
      errors: {},
    };

    for (const healthCheck of healthChecks) {
      try {
        await this.updateHealthCheck(healthCheck);
        result.updated.push(healthCheck.id);
      } catch (error) {
        result.success = false;
        result.failed.push(healthCheck.id);
        result.errors[healthCheck.id] = error instanceof Error ? error.message : "Unknown error";
      }
    }

    return result;
  }

  /**
   * Test connection to the server (uses public health endpoint)
   */
  async testConnection(): Promise<boolean> {
    try {
      // Use the public /health endpoint which doesn't require JWT authentication
      const url = `${this.apiUrl}/health`;
      logger.request("HEAD", url);
      const response = await fetch(url, {
        method: "HEAD",
      });
      logger.request("HEAD", url, response.status);
      return response.ok;
    } catch (error) {
      logger.debug("Connection test failed", { error: error instanceof Error ? error.message : error });
      return false;
    }
  }

  /**
   * Activate mission on this server (requires JWT authentication)
   * Now uses ServerMission instead of full Mission to send only server-specific data
   */
  async activateMission(serverMission: ServerMission): Promise<void> {
    try {
      const url = `${this.apiUrl}/active-mission`;
      logger.request("POST", url);
      const response = await this.authService.authenticatedFetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ serverMission }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        logger.request("POST", url, response.status, { error: errorText });
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }
      logger.request("POST", url, response.status);
    } catch (error) {
      logger.error("Failed to activate mission", { error: error instanceof Error ? error.message : error });
      throw new Error(`Failed to activate mission: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  /**
   * Deactivate mission on this server (requires JWT authentication)
   */
  async deactivateMission(): Promise<void> {
    try {
      const url = `${this.apiUrl}/active-mission`;
      logger.request("DELETE", url);
      const response = await this.authService.authenticatedFetch(url, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        logger.request("DELETE", url, response.status, { error: errorText });
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }
      logger.request("DELETE", url, response.status);
    } catch (error) {
      logger.error("Failed to deactivate mission", { error: error instanceof Error ? error.message : error });
      throw new Error(`Failed to deactivate mission: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  /**
   * Get active mission from this server (requires JWT authentication)
   */
  async getActiveMission(): Promise<Mission | null> {
    try {
      const url = `${this.apiUrl}/active-mission`;
      logger.request("GET", url);
      const response = await this.authService.authenticatedFetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        if (response.status === 404) {
          // No active mission
          logger.request("GET", url, response.status);
          return null;
        }
        const errorText = await response.text();
        logger.request("GET", url, response.status, { error: errorText });
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      const data = await response.json();
      logger.request("GET", url, response.status);
      return data.mission || null;
    } catch (error) {
      logger.error("Failed to get active mission", { error: error instanceof Error ? error.message : error });
      throw new Error(`Failed to get active mission: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  /**
   * Get health check data for active mission (requires JWT authentication)
   */
  async getHealthCheckData(): Promise<HealthCheckData[]> {
    try {
      const url = `${this.apiUrl}/health-checks-data`;
      logger.request("GET", url);
      const response = await this.authService.authenticatedFetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        logger.request("GET", url, response.status, { error: response.statusText });
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      logger.request("GET", url, response.status);
      return Array.isArray(data.healthChecks) ? data.healthChecks : [];
    } catch (error) {
      logger.error("Failed to fetch health check data", { error: error instanceof Error ? error.message : error });
      throw new Error(`Failed to fetch health check data: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  /**
   * Get health check data for active mission (no authentication required)
   * Calls /health-checks/mission/{managerId}/{userId} on Odyssey Health Server
   */
  async getMissionHealthChecks(managerId: string, userId: string): Promise<MissionHealthCheckResponse | null> {
    try {
      const url = `${this.apiUrl}/health-checks/mission/${managerId}/${userId}`;
      logger.request("GET", url);

      const response = await fetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        logger.request("GET", url, response.status, { error: response.statusText });
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      logger.request("GET", url, response.status);
      return data;
    } catch (error) {
      logger.error("Failed to get mission health checks", {
        error: error instanceof Error ? error.message : error,
      });
      return null;
    }
  }

  /**
   * Get server health status (public endpoint, no authentication required)
   * Calls /system/status endpoint on Odyssey Health Server
   */
  async getServerHealth(): Promise<ServerHealthInfo | null> {
    try {
      const url = `${this.apiUrl}/system/status`;
      logger.request("GET", url);
      const response = await fetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        logger.request("GET", url, response.status, { error: response.statusText });
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      logger.request("GET", url, response.status);
      return data;
    } catch (error) {
      logger.error("Failed to get server health", { error: error instanceof Error ? error.message : error });
      return null;
    }
  }

  // ==================== ALERT METHODS ====================

  /**
   * Get all active alerts for the current user's active mission (requires JWT authentication)
   * Calls /api/v1/alerts endpoint on Odyssey Health Server
   */
  async getAlerts(): Promise<AlertsResponse> {
    try {
      const url = `${this.apiUrl}/api/v1/alerts`;
      logger.request("GET", url);
      const response = await this.authService.authenticatedFetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        logger.request("GET", url, response.status, { error: errorText });
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      const data = await response.json();
      logger.request("GET", url, response.status);
      return data;
    } catch (error) {
      logger.error("Failed to get alerts", { error: error instanceof Error ? error.message : error });
      throw new Error(`Failed to get alerts: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  /**
   * Get a specific alert by ID (requires JWT authentication)
   * Calls /api/v1/alerts/{alert_id} endpoint on Odyssey Health Server
   */
  async getAlert(alertId: string): Promise<ActiveAlertWithAck> {
    try {
      const url = `${this.apiUrl}/api/v1/alerts/${encodeURIComponent(alertId)}`;
      logger.request("GET", url);
      const response = await this.authService.authenticatedFetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        logger.request("GET", url, response.status, { error: errorText });
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      const data = await response.json();
      logger.request("GET", url, response.status);
      return data;
    } catch (error) {
      logger.error("Failed to get alert", { error: error instanceof Error ? error.message : error, alertId });
      throw new Error(`Failed to get alert: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  /**
   * Acknowledge an active alert (requires JWT authentication)
   * Calls POST /api/v1/alerts/{alert_id}/acknowledge endpoint on Odyssey Health Server
   */
  async acknowledgeAlert(alertId: string): Promise<AcknowledgeResponse> {
    try {
      const url = `${this.apiUrl}/api/v1/alerts/${encodeURIComponent(alertId)}/acknowledge`;
      logger.request("POST", url);
      const response = await this.authService.authenticatedFetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        logger.request("POST", url, response.status, { error: errorText });
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      const data = await response.json();
      logger.request("POST", url, response.status);
      return data;
    } catch (error) {
      logger.error("Failed to acknowledge alert", { error: error instanceof Error ? error.message : error, alertId });
      throw new Error(`Failed to acknowledge alert: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  /**
   * Remove acknowledgment from an active alert (requires JWT authentication)
   * Calls DELETE /api/v1/alerts/{alert_id}/acknowledge endpoint on Odyssey Health Server
   */
  async unacknowledgeAlert(alertId: string): Promise<void> {
    try {
      const url = `${this.apiUrl}/api/v1/alerts/${encodeURIComponent(alertId)}/acknowledge`;
      logger.request("DELETE", url);
      const response = await this.authService.authenticatedFetch(url, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        logger.request("DELETE", url, response.status, { error: errorText });
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      logger.request("DELETE", url, response.status);
    } catch (error) {
      logger.error("Failed to unacknowledge alert", { error: error instanceof Error ? error.message : error, alertId });
      throw new Error(`Failed to unacknowledge alert: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  /**
   * Connect to the alert WebSocket stream for real-time updates (requires JWT authentication)
   * Connects to /api/v1/alerts/stream endpoint on Odyssey Health Server
   *
   * @param callbacks - Callback functions for handling WebSocket events
   * @returns AlertWebSocketConnection object with control methods
   */
  connectToAlertStream(callbacks: AlertStreamCallbacks): AlertWebSocketConnection {
    const token = this.authService.getToken();
    if (!token) {
      logger.error("Cannot connect to alert stream - no authentication token");
      callbacks.onError?.("No authentication token available", "AUTH_REQUIRED");
      return {
        close: () => {},
        isConnected: () => false,
        sendPing: () => {},
      };
    }

    // Construct WebSocket URL
    const protocol = this.baseUrl.startsWith("https") ? "wss:" : "ws:";
    const host = this.baseUrl.replace(/^https?:\/\//, "");
    const wsUrl = `${protocol}//${host}:${this.port}/api/v1/alerts/stream`;

    logger.websocket("Connecting to alert stream", wsUrl);

    let ws: WebSocket;
    let isConnected = false;
    let authSent = false;

    try {
      ws = new WebSocket(wsUrl);
    } catch (error) {
      logger.error("Failed to create alert WebSocket", { error: error instanceof Error ? error.message : error });
      callbacks.onError?.("Failed to create WebSocket connection", "CONNECTION_FAILED");
      return {
        close: () => {},
        isConnected: () => false,
        sendPing: () => {},
      };
    }

    ws.onopen = () => {
      logger.websocket("Alert stream WebSocket opened, sending auth", wsUrl);
      // Send authentication message
      ws.send(JSON.stringify({ type: "AUTH", token: `Bearer ${token}` }));
      authSent = true;
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        logger.verbose("Alert stream message received", { type: message.type });

        switch (message.type) {
          case "CONNECTED":
            isConnected = true;
            logger.websocket("Alert stream connected", wsUrl, {
              managerId: message.manager_id,
              userId: message.user_id,
            });
            callbacks.onConnected?.(message.manager_id, message.user_id);
            break;

          case "ALERT_EVENT":
            logger.info("Alert event received", {
              eventType: message.event?.event_type,
              alertId: message.event?.alert?.alert_id,
              severity: message.event?.alert?.severity,
            });
            callbacks.onAlertEvent?.(message.event);
            break;

          case "HEARTBEAT":
            logger.verbose("Alert stream heartbeat", { timestamp: message.timestamp });
            callbacks.onHeartbeat?.(message.timestamp);
            break;

          case "PONG":
            logger.verbose("Alert stream pong received", { timestamp: message.timestamp });
            break;

          case "ERROR":
            logger.error("Alert stream error", { error: message.error, code: message.code });
            callbacks.onError?.(message.error, message.code);
            break;

          default:
            logger.debug("Unknown alert stream message type", { type: message.type });
        }
      } catch (error) {
        logger.error("Failed to parse alert stream message", {
          error: error instanceof Error ? error.message : error,
          rawData: event.data,
        });
      }
    };

    ws.onerror = (error) => {
      logger.websocket("Alert stream error", wsUrl, { error });
      callbacks.onError?.("WebSocket connection error", "CONNECTION_ERROR");
    };

    ws.onclose = (event) => {
      isConnected = false;
      logger.websocket("Alert stream closed", wsUrl, {
        code: event.code,
        reason: event.reason || "No reason provided",
        wasClean: event.wasClean,
      });
      callbacks.onDisconnect?.(event.code, event.reason || "Connection closed");
    };

    return {
      close: () => {
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close(1000, "Client closing connection");
        }
      },
      isConnected: () => isConnected,
      sendPing: () => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "PING" }));
        }
      },
    };
  }
}
