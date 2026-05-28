import React, { useState, useEffect, useCallback } from "react";
import { useStore } from "@nanostores/react";
import {
  FiAlertTriangle,
  FiAlertCircle,
  FiAlertOctagon,
  FiInfo,
  FiRefreshCw,
  FiFilter,
  FiCheck,
  FiX,
  FiWifi,
  FiWifiOff,
} from "react-icons/fi";
import {
  alertStore,
  alertActions,
  sortedAlerts,
  unacknowledgedCount,
  totalAlertCount,
  alertsBySeverity,
  isAnyServerConnected,
} from "../../stores/alerts";
import { activeMissionStore } from "../../stores/active-mission";
import { OdysseyHealthClient } from "../../lib/odyssey-health-client";
import { authActions, authState } from "../../stores/auth";
import AlertCard from "./AlertCard";
import logger from "../../lib/logger";

type SeverityFilter = "All" | "Emergency" | "Critical" | "Warning" | "Info";
type AckFilter = "All" | "Unacknowledged" | "Acknowledged";

const AlertsPage: React.FC = () => {
  const store = useStore(alertStore);
  const alerts = useStore(sortedAlerts);
  const unackCount = useStore(unacknowledgedCount);
  const totalCount = useStore(totalAlertCount);
  const grouped = useStore(alertsBySeverity);
  const anyConnected = useStore(isAnyServerConnected);
  const activeMission = useStore(activeMissionStore);
  const auth = useStore(authState);

  const [acknowledgingIds, setAcknowledgingIds] = useState<Set<string>>(new Set());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("All");
  const [ackFilter, setAckFilter] = useState<AckFilter>("All");
  const [showFilters, setShowFilters] = useState(false);

  const authService = authActions.getAuthService();
  const mission = activeMission.activeMission;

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
          // Heartbeat received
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

  // Initial fetch and connect
  useEffect(() => {
    if (mission?.servers && mission.servers.length > 0) {
      fetchAlerts();
      connectAlertStreams();
    }

    return () => {
      alertActions.closeAllConnections();
    };
  }, [mission?.id]);

  // Periodic polling (every 10 seconds on this page)
  useEffect(() => {
    if (!mission?.servers || mission.servers.length === 0) {
      return;
    }

    const pollInterval = setInterval(() => {
      fetchAlerts();
    }, 10000);

    return () => clearInterval(pollInterval);
  }, [mission?.servers, fetchAlerts]);

  // Handle acknowledge alert
  const handleAcknowledge = async (serverId: string, alertId: string) => {
    const key = `${serverId}:${alertId}`;
    setAcknowledgingIds((prev) => new Set(prev).add(key));

    // Optimistic update
    alertActions.acknowledgeAlert(serverId, alertId);

    try {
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

      alertActions.unacknowledgeAlert(serverId, alertId);
    } finally {
      setAcknowledgingIds((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  // Handle unacknowledge alert
  const handleUnacknowledge = async (serverId: string, alertId: string) => {
    const key = `${serverId}:${alertId}`;
    setAcknowledgingIds((prev) => new Set(prev).add(key));

    // Optimistic update
    alertActions.unacknowledgeAlert(serverId, alertId);

    try {
      const [url, portStr] = serverId.split(":");
      const port = parseInt(portStr, 10);

      const client = new OdysseyHealthClient(url, port, authService);
      await client.unacknowledgeAlert(alertId);

      logger.info("Alert unacknowledged", { serverId, alertId });
    } catch (error) {
      logger.error("Failed to unacknowledge alert", {
        serverId,
        alertId,
        error: error instanceof Error ? error.message : error,
      });

      alertActions.acknowledgeAlert(serverId, alertId);
    } finally {
      setAcknowledgingIds((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  // Filter alerts
  const filteredAlerts = alerts.filter((alert) => {
    // Severity filter
    if (severityFilter !== "All" && alert.alert.severity !== severityFilter) {
      return false;
    }

    // Ack filter
    if (ackFilter === "Unacknowledged" && alert.acknowledged) {
      return false;
    }
    if (ackFilter === "Acknowledged" && !alert.acknowledged) {
      return false;
    }

    return true;
  });

  // Find serverId for an alert
  const getServerIdForAlert = (alertId: string): string => {
    for (const [key] of store.alerts.entries()) {
      if (key.endsWith(`:${alertId}`)) {
        return key.split(":").slice(0, -1).join(":");
      }
    }
    return "";
  };

  // No active mission state
  if (!mission) {
    return (
      <div className="max-w-4xl mx-auto p-6">
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-8 text-center">
          <FiAlertTriangle className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">No Active Mission</h2>
          <p className="text-gray-600 dark:text-gray-400 mb-4">
            Activate a mission to view alerts from connected servers.
          </p>
          <a
            href="/active-mission"
            className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white 
                       font-medium rounded-lg transition-colors"
          >
            Go to Active Mission
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Alerts</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">
            Mission: <span className="font-medium">{mission.name}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          {/* Connection status */}
          <span
            className={`flex items-center gap-1 text-sm ${anyConnected ? "text-green-600 dark:text-green-400" : "text-gray-500 dark:text-gray-400"}`}
            title={anyConnected ? "Real-time updates active" : "Using polling for updates"}
          >
            {anyConnected ? <FiWifi className="w-4 h-4" /> : <FiWifiOff className="w-4 h-4" />}
            <span className="hidden sm:inline">{anyConnected ? "Live" : "Polling"}</span>
          </span>

          {/* Refresh button */}
          <button
            onClick={fetchAlerts}
            disabled={isRefreshing}
            className="flex items-center gap-2 px-3 py-2 bg-gray-100 dark:bg-gray-700 
                       hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg transition-colors
                       disabled:opacity-50 text-gray-700 dark:text-gray-200"
          >
            <FiRefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-4">
          <div className="text-2xl font-bold text-gray-900 dark:text-white">{totalCount}</div>
          <div className="text-sm text-gray-500 dark:text-gray-400">Total Active</div>
        </div>
        <div className="bg-red-50 dark:bg-red-900/30 rounded-lg shadow p-4">
          <div className="text-2xl font-bold text-red-600 dark:text-red-400">
            {grouped.Emergency.length + grouped.Critical.length}
          </div>
          <div className="text-sm text-red-600 dark:text-red-400">Critical+</div>
        </div>
        <div className="bg-yellow-50 dark:bg-yellow-900/30 rounded-lg shadow p-4">
          <div className="text-2xl font-bold text-yellow-600 dark:text-yellow-400">{grouped.Warning.length}</div>
          <div className="text-sm text-yellow-600 dark:text-yellow-400">Warnings</div>
        </div>
        <div className="bg-blue-50 dark:bg-blue-900/30 rounded-lg shadow p-4">
          <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">{grouped.Info.length}</div>
          <div className="text-sm text-blue-600 dark:text-blue-400">Info</div>
        </div>
        <div className="bg-green-50 dark:bg-green-900/30 rounded-lg shadow p-4">
          <div className="text-2xl font-bold text-green-600 dark:text-green-400">{totalCount - unackCount}</div>
          <div className="text-sm text-green-600 dark:text-green-400">Acknowledged</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setShowFilters(!showFilters)}
            className="flex items-center gap-2 text-gray-700 dark:text-gray-300 hover:text-gray-900 
                       dark:hover:text-white transition-colors"
          >
            <FiFilter className="w-4 h-4" />
            <span>Filters</span>
            {(severityFilter !== "All" || ackFilter !== "All") && (
              <span
                className="px-2 py-0.5 bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 
                             text-xs rounded-full"
              >
                Active
              </span>
            )}
          </button>

          {(severityFilter !== "All" || ackFilter !== "All") && (
            <button
              onClick={() => {
                setSeverityFilter("All");
                setAckFilter("All");
              }}
              className="text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 
                         dark:hover:text-gray-200 transition-colors"
            >
              Clear filters
            </button>
          )}
        </div>

        {showFilters && (
          <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700 flex flex-wrap gap-4">
            {/* Severity Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Severity</label>
              <div className="flex flex-wrap gap-2">
                {(["All", "Emergency", "Critical", "Warning", "Info"] as SeverityFilter[]).map((level) => (
                  <button
                    key={level}
                    onClick={() => setSeverityFilter(level)}
                    className={`px-3 py-1 text-sm rounded-full transition-colors ${
                      severityFilter === level
                        ? "bg-blue-600 text-white"
                        : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>

            {/* Acknowledgment Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Status</label>
              <div className="flex flex-wrap gap-2">
                {(["All", "Unacknowledged", "Acknowledged"] as AckFilter[]).map((status) => (
                  <button
                    key={status}
                    onClick={() => setAckFilter(status)}
                    className={`px-3 py-1 text-sm rounded-full transition-colors ${
                      ackFilter === status
                        ? "bg-blue-600 text-white"
                        : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Results count */}
      <div className="flex items-center justify-between text-sm text-gray-500 dark:text-gray-400">
        <span>
          Showing {filteredAlerts.length} of {totalCount} alerts
        </span>
        {store.lastUpdated && <span>Last updated: {new Date(store.lastUpdated).toLocaleTimeString()}</span>}
      </div>

      {/* Alert List */}
      {store.isLoading && filteredAlerts.length === 0 ? (
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="bg-white dark:bg-gray-800 rounded-lg shadow p-4 animate-pulse">
              <div className="flex items-start gap-3">
                <div className="w-6 h-6 bg-gray-200 dark:bg-gray-700 rounded"></div>
                <div className="flex-1 space-y-2">
                  <div className="h-5 bg-gray-200 dark:bg-gray-700 rounded w-1/3"></div>
                  <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-2/3"></div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : filteredAlerts.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-8 text-center">
          <FiCheck className="w-16 h-16 text-green-500 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
            {severityFilter !== "All" || ackFilter !== "All" ? "No matching alerts" : "All Clear"}
          </h3>
          <p className="text-gray-600 dark:text-gray-400">
            {severityFilter !== "All" || ackFilter !== "All"
              ? "Try adjusting your filters to see more alerts."
              : "No active alerts for this mission."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredAlerts.map((alertWithAck) => {
            const serverId = getServerIdForAlert(alertWithAck.alert.alert_id);
            const key = `${serverId}:${alertWithAck.alert.alert_id}`;

            return (
              <AlertCard
                key={key}
                alert={alertWithAck}
                serverId={serverId}
                onAcknowledge={handleAcknowledge}
                onUnacknowledge={handleUnacknowledge}
                isAcknowledging={acknowledgingIds.has(key)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AlertsPage;
