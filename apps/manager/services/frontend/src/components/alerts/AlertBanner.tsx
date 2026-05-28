import React, { useState, useEffect, useCallback } from "react";
import { useStore } from "@nanostores/react";
import {
  FiAlertTriangle,
  FiAlertCircle,
  FiAlertOctagon,
  FiInfo,
  FiChevronDown,
  FiChevronUp,
  FiExternalLink,
  FiRefreshCw,
  FiWifi,
  FiWifiOff,
} from "react-icons/fi";
import {
  alertStore,
  alertActions,
  unacknowledgedAlerts,
  unacknowledgedCount,
  unacknowledgedCountBySeverity,
  highestUnacknowledgedSeverity,
  isAnyServerConnected,
} from "../../stores/alerts";
import { OdysseyHealthClient } from "../../lib/odyssey-health-client";
import { authActions } from "../../stores/auth";
import type { Mission } from "../../types";
import AlertCard from "./AlertCard";
import logger from "../../lib/logger";

// Severity banner colors (for the overall banner based on highest severity)
const BANNER_SEVERITY_STYLES: Record<string, { bg: string; border: string; text: string }> = {
  Emergency: {
    bg: "bg-red-100 dark:bg-red-900/50",
    border: "border-red-500",
    text: "text-red-900 dark:text-red-100",
  },
  Critical: {
    bg: "bg-red-50 dark:bg-red-900/40",
    border: "border-red-400",
    text: "text-red-800 dark:text-red-200",
  },
  Warning: {
    bg: "bg-yellow-50 dark:bg-yellow-900/40",
    border: "border-yellow-400",
    text: "text-yellow-800 dark:text-yellow-200",
  },
  Info: {
    bg: "bg-blue-50 dark:bg-blue-900/40",
    border: "border-blue-400",
    text: "text-blue-800 dark:text-blue-200",
  },
};

// Get the appropriate icon based on severity
function getSeverityIcon(severity: string | null, className: string = "w-5 h-5") {
  switch (severity) {
    case "Emergency":
      return <FiAlertOctagon className={className} />;
    case "Critical":
      return <FiAlertCircle className={className} />;
    case "Warning":
      return <FiAlertTriangle className={className} />;
    case "Info":
    default:
      return <FiInfo className={className} />;
  }
}

interface AlertBannerProps {
  mission: Mission | null;
}

const AlertBanner: React.FC<AlertBannerProps> = ({ mission }) => {
  const store = useStore(alertStore);
  const unackAlerts = useStore(unacknowledgedAlerts);
  const unackCount = useStore(unacknowledgedCount);
  const countBySeverity = useStore(unacknowledgedCountBySeverity);
  const highestSeverity = useStore(highestUnacknowledgedSeverity);
  const anyConnected = useStore(isAnyServerConnected);

  const [acknowledgingIds, setAcknowledgingIds] = useState<Set<string>>(new Set());
  const [isRefreshing, setIsRefreshing] = useState(false);

  const authService = authActions.getAuthService();

  // Create server ID from URL and port
  const getServerId = (url: string, port: number) => `${url}:${port}`;

  // Fetch alerts from all mission servers
  const fetchAlerts = useCallback(async () => {
    if (!mission?.servers || mission.servers.length === 0) {
      return;
    }

    setIsRefreshing(true);
    alertActions.setLoading(true);

    try {
      for (const server of mission.servers) {
        const serverId = getServerId(server.url, server.port);
        try {
          const client = new OdysseyHealthClient(server.url, server.port, authService);
          const response = await client.getAlerts();

          logger.info("Fetched alerts from server", {
            serverId,
            alertCount: response.alerts.length,
            unacknowledged: response.unacknowledged_count,
          });

          alertActions.setAlertsForServer(serverId, response.alerts);
        } catch (error) {
          logger.error("Failed to fetch alerts from server", {
            serverId,
            error: error instanceof Error ? error.message : error,
          });
          // Don't clear alerts on error - keep stale data
        }
      }
    } finally {
      setIsRefreshing(false);
      alertActions.setLoading(false);
    }
  }, [mission?.servers, authService]);

  // Connect to alert WebSocket streams
  const connectAlertStreams = useCallback(() => {
    if (!mission?.servers || mission.servers.length === 0) {
      return;
    }

    for (const server of mission.servers) {
      const serverId = getServerId(server.url, server.port);

      // Skip if already connected or connecting
      const existingConn = store.serverConnections[serverId];
      if (existingConn?.status === "connected" || existingConn?.status === "connecting") {
        continue;
      }

      alertActions.setServerConnecting(serverId, server.url, server.port);

      const client = new OdysseyHealthClient(server.url, server.port, authService);
      const connection = client.connectToAlertStream({
        onConnected: (managerId, userId) => {
          logger.info("Alert stream connected", { serverId, managerId, userId });
          alertActions.setServerConnected(serverId, connection);
        },
        onAlertEvent: (event) => {
          logger.info("Received alert event", {
            serverId,
            eventType: event.event_type,
            alertId: event.alert.alert_id,
          });
          alertActions.handleAlertEvent(serverId, event);
        },
        onHeartbeat: () => {
          // Heartbeat received - connection is alive
        },
        onError: (error, code) => {
          logger.error("Alert stream error", { serverId, error, code });
          alertActions.setServerDisconnected(serverId, error);
        },
        onDisconnect: (code, reason) => {
          logger.warn("Alert stream disconnected", { serverId, code, reason });
          alertActions.setServerDisconnected(serverId, reason);
        },
      });
    }
  }, [mission?.servers, authService, store.serverConnections]);

  // Initial fetch and connect on mission change
  useEffect(() => {
    if (mission?.servers && mission.servers.length > 0) {
      fetchAlerts();
      connectAlertStreams();
    }

    // Cleanup on unmount
    return () => {
      alertActions.closeAllConnections();
    };
  }, [mission?.id]); // Re-run when mission changes

  // Periodic polling as fallback (every 30 seconds)
  useEffect(() => {
    if (!mission?.servers || mission.servers.length === 0) {
      return;
    }

    const pollInterval = setInterval(() => {
      fetchAlerts();
    }, 30000);

    return () => clearInterval(pollInterval);
  }, [mission?.servers, fetchAlerts]);

  // Handle acknowledge alert
  const handleAcknowledge = async (serverId: string, alertId: string) => {
    const key = `${serverId}:${alertId}`;
    setAcknowledgingIds((prev) => new Set(prev).add(key));

    // Optimistic update
    alertActions.acknowledgeAlert(serverId, alertId);

    try {
      // Parse serverId to get url and port
      const [url, portStr] = serverId.split(":");
      const port = parseInt(portStr, 10);

      const client = new OdysseyHealthClient(url, port, authService);
      await client.acknowledgeAlert(alertId);

      logger.info("Alert acknowledged", { serverId, alertId });
    } catch (error) {
      logger.error("Failed to acknowledge alert", {
        serverId,
        alertId,
        error: error instanceof Error ? error.message : error,
      });

      // Revert optimistic update
      alertActions.unacknowledgeAlert(serverId, alertId);
    } finally {
      setAcknowledgingIds((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  // Don't render if no unacknowledged alerts
  if (unackCount === 0) {
    return null;
  }

  const styles = BANNER_SEVERITY_STYLES[highestSeverity || "Info"];

  // Build severity summary string
  const severitySummary = [];
  if (countBySeverity.Emergency > 0) severitySummary.push(`${countBySeverity.Emergency} Emergency`);
  if (countBySeverity.Critical > 0) severitySummary.push(`${countBySeverity.Critical} Critical`);
  if (countBySeverity.Warning > 0) severitySummary.push(`${countBySeverity.Warning} Warning`);
  if (countBySeverity.Info > 0) severitySummary.push(`${countBySeverity.Info} Info`);

  return (
    <div className={`rounded-lg border ${styles.border} ${styles.bg} overflow-hidden shadow-sm`}>
      {/* Collapsed Header */}
      <div
        className={`px-4 py-3 flex items-center justify-between cursor-pointer 
                    hover:bg-black/5 dark:hover:bg-white/5 transition-colors ${styles.text}`}
        onClick={() => alertActions.toggleBanner()}
      >
        <div className="flex items-center gap-3">
          {/* Icon with optional pulse for Emergency */}
          <span className={highestSeverity === "Emergency" ? "animate-pulse" : ""}>
            {getSeverityIcon(highestSeverity, "w-5 h-5")}
          </span>

          {/* Alert count and summary */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold">
              {unackCount} Unacknowledged Alert{unackCount !== 1 ? "s" : ""}
            </span>
            <span className="text-sm opacity-75">({severitySummary.join(", ")})</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Connection status indicator */}
          <span
            className={`text-xs flex items-center gap-1 ${anyConnected ? "text-green-600 dark:text-green-400" : "text-gray-500 dark:text-gray-400"}`}
            title={anyConnected ? "Real-time updates active" : "Using polling for updates"}
          >
            {anyConnected ? <FiWifi className="w-3 h-3" /> : <FiWifiOff className="w-3 h-3" />}
          </span>

          {/* Refresh button */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              fetchAlerts();
            }}
            disabled={isRefreshing}
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 transition-colors disabled:opacity-50"
            title="Refresh alerts"
          >
            <FiRefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} />
          </button>

          {/* View all link */}
          <a
            href="/alerts"
            onClick={(e) => e.stopPropagation()}
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
            title="View all alerts"
          >
            <FiExternalLink className="w-4 h-4" />
          </a>

          {/* Expand/collapse toggle */}
          <span className="p-1">
            {store.isBannerExpanded ? <FiChevronUp className="w-4 h-4" /> : <FiChevronDown className="w-4 h-4" />}
          </span>
        </div>
      </div>

      {/* Expanded Content */}
      {store.isBannerExpanded && (
        <div className="border-t border-inherit bg-white/50 dark:bg-black/20">
          <div className="p-4 space-y-2 max-h-80 overflow-y-auto">
            {unackAlerts.slice(0, 5).map((alertWithAck) => {
              // Find the server ID for this alert
              let serverId = "";
              for (const [key] of store.alerts.entries()) {
                if (key.endsWith(`:${alertWithAck.alert.alert_id}`)) {
                  serverId = key.split(":").slice(0, -1).join(":");
                  break;
                }
              }

              const key = `${serverId}:${alertWithAck.alert.alert_id}`;
              return (
                <AlertCard
                  key={key}
                  alert={alertWithAck}
                  serverId={serverId}
                  onAcknowledge={handleAcknowledge}
                  isAcknowledging={acknowledgingIds.has(key)}
                  compact
                />
              );
            })}

            {unackCount > 5 && (
              <div className="text-center pt-2">
                <a href="/alerts" className="text-sm text-blue-600 dark:text-blue-400 hover:underline">
                  View all {unackCount} alerts →
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AlertBanner;
