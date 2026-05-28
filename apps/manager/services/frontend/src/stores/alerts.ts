import { atom, computed } from "nanostores";
import type {
  ActiveAlert,
  ActiveAlertWithAck,
  AlertEvent,
  AlertWebSocketConnection,
} from "../lib/odyssey-health-client";

// Alert severity priority for sorting (higher = more severe)
export const ALERT_SEVERITY_PRIORITY: Record<string, number> = {
  Info: 0,
  Warning: 1,
  Critical: 2,
  Emergency: 3,
};

// Server connection state for tracking WebSocket connections
export interface AlertServerConnection {
  serverId: string;
  serverUrl: string;
  serverPort: number;
  status: "disconnected" | "connecting" | "connected" | "error";
  lastConnected: string | null;
  lastError: string | null;
  connection: AlertWebSocketConnection | null;
}

// Main alert store state
export interface AlertStore {
  // All alerts from all servers (keyed by serverId:alertId)
  alerts: Map<string, ActiveAlertWithAck>;
  // Connection states per server
  serverConnections: Record<string, AlertServerConnection>;
  // Loading state for initial fetch
  isLoading: boolean;
  // Last fetch timestamp
  lastUpdated: string | null;
  // Error state
  error: string | null;
  // Banner expanded state
  isBannerExpanded: boolean;
}

// Create the main alert store
export const alertStore = atom<AlertStore>({
  alerts: new Map(),
  serverConnections: {},
  isLoading: false,
  lastUpdated: null,
  error: null,
  isBannerExpanded: false,
});

// Computed: Get all alerts as an array sorted by severity and time
export const sortedAlerts = computed(alertStore, (store) => {
  const alertsArray = Array.from(store.alerts.values());

  return alertsArray.sort((a, b) => {
    // Sort by severity (higher first)
    const severityDiff =
      (ALERT_SEVERITY_PRIORITY[b.alert.severity] || 0) - (ALERT_SEVERITY_PRIORITY[a.alert.severity] || 0);
    if (severityDiff !== 0) return severityDiff;

    // Then by triggered time (newer first)
    return new Date(b.alert.triggered_at).getTime() - new Date(a.alert.triggered_at).getTime();
  });
});

// Computed: Get unacknowledged alerts only
export const unacknowledgedAlerts = computed(sortedAlerts, (alerts) => {
  return alerts.filter((alert) => !alert.acknowledged);
});

// Computed: Get count of unacknowledged alerts
export const unacknowledgedCount = computed(unacknowledgedAlerts, (alerts) => alerts.length);

// Computed: Get total alert count
export const totalAlertCount = computed(alertStore, (store) => store.alerts.size);

// Computed: Get alerts grouped by severity
export const alertsBySeverity = computed(sortedAlerts, (alerts) => {
  const grouped: Record<string, ActiveAlertWithAck[]> = {
    Emergency: [],
    Critical: [],
    Warning: [],
    Info: [],
  };

  for (const alert of alerts) {
    if (grouped[alert.alert.severity]) {
      grouped[alert.alert.severity].push(alert);
    }
  }

  return grouped;
});

// Computed: Get the highest severity among unacknowledged alerts
export const highestUnacknowledgedSeverity = computed(unacknowledgedAlerts, (alerts) => {
  if (alerts.length === 0) return null;

  let highest: string = "Info";
  let highestPriority = 0;

  for (const alert of alerts) {
    const priority = ALERT_SEVERITY_PRIORITY[alert.alert.severity] || 0;
    if (priority > highestPriority) {
      highestPriority = priority;
      highest = alert.alert.severity;
    }
  }

  return highest as "Info" | "Warning" | "Critical" | "Emergency";
});

// Computed: Count of unacknowledged alerts by severity
export const unacknowledgedCountBySeverity = computed(unacknowledgedAlerts, (alerts) => {
  const counts: Record<string, number> = {
    Emergency: 0,
    Critical: 0,
    Warning: 0,
    Info: 0,
  };

  for (const alert of alerts) {
    if (counts[alert.alert.severity] !== undefined) {
      counts[alert.alert.severity]++;
    }
  }

  return counts;
});

// Computed: Check if any server is connected
export const isAnyServerConnected = computed(alertStore, (store) => {
  return Object.values(store.serverConnections).some((conn) => conn.status === "connected");
});

// Generate a unique key for an alert (combines serverId and alertId)
function getAlertKey(serverId: string, alertId: string): string {
  return `${serverId}:${alertId}`;
}

// Actions for managing alert state
export const alertActions = {
  /**
   * Set loading state
   */
  setLoading: (isLoading: boolean) => {
    alertStore.set({
      ...alertStore.get(),
      isLoading,
    });
  },

  /**
   * Set error state
   */
  setError: (error: string | null) => {
    alertStore.set({
      ...alertStore.get(),
      error,
      isLoading: false,
    });
  },

  /**
   * Set all alerts for a server (replaces existing alerts for that server)
   */
  setAlertsForServer: (serverId: string, alerts: ActiveAlertWithAck[]) => {
    const current = alertStore.get();
    const newAlerts = new Map(current.alerts);

    // Remove existing alerts for this server
    for (const key of newAlerts.keys()) {
      if (key.startsWith(`${serverId}:`)) {
        newAlerts.delete(key);
      }
    }

    // Add new alerts
    for (const alert of alerts) {
      const key = getAlertKey(serverId, alert.alert.alert_id);
      newAlerts.set(key, alert);
    }

    alertStore.set({
      ...current,
      alerts: newAlerts,
      lastUpdated: new Date().toISOString(),
      isLoading: false,
      error: null,
    });
  },

  /**
   * Add or update a single alert
   */
  upsertAlert: (serverId: string, alert: ActiveAlertWithAck) => {
    const current = alertStore.get();
    const newAlerts = new Map(current.alerts);
    const key = getAlertKey(serverId, alert.alert.alert_id);
    newAlerts.set(key, alert);

    alertStore.set({
      ...current,
      alerts: newAlerts,
      lastUpdated: new Date().toISOString(),
    });
  },

  /**
   * Remove an alert (when deactivated)
   */
  removeAlert: (serverId: string, alertId: string) => {
    const current = alertStore.get();
    const newAlerts = new Map(current.alerts);
    const key = getAlertKey(serverId, alertId);
    newAlerts.delete(key);

    alertStore.set({
      ...current,
      alerts: newAlerts,
      lastUpdated: new Date().toISOString(),
    });
  },

  /**
   * Handle an alert event from WebSocket
   */
  handleAlertEvent: (serverId: string, event: AlertEvent) => {
    switch (event.event_type) {
      case "ACTIVATED":
        alertActions.upsertAlert(serverId, {
          alert: event.alert,
          acknowledged: false,
          acknowledged_at: null,
        });
        break;

      case "DEACTIVATED":
        alertActions.removeAlert(serverId, event.alert.alert_id);
        break;

      case "UPDATED":
        // Update the alert but preserve acknowledgment status
        const current = alertStore.get();
        const key = getAlertKey(serverId, event.alert.alert_id);
        const existingAlert = current.alerts.get(key);

        alertActions.upsertAlert(serverId, {
          alert: event.alert,
          acknowledged: existingAlert?.acknowledged || false,
          acknowledged_at: existingAlert?.acknowledged_at || null,
        });
        break;
    }
  },

  /**
   * Mark an alert as acknowledged (optimistic update)
   */
  acknowledgeAlert: (serverId: string, alertId: string) => {
    const current = alertStore.get();
    const key = getAlertKey(serverId, alertId);
    const alert = current.alerts.get(key);

    if (alert) {
      const newAlerts = new Map(current.alerts);
      newAlerts.set(key, {
        ...alert,
        acknowledged: true,
        acknowledged_at: new Date().toISOString(),
      });

      alertStore.set({
        ...current,
        alerts: newAlerts,
      });
    }
  },

  /**
   * Mark an alert as unacknowledged (optimistic update)
   */
  unacknowledgeAlert: (serverId: string, alertId: string) => {
    const current = alertStore.get();
    const key = getAlertKey(serverId, alertId);
    const alert = current.alerts.get(key);

    if (alert) {
      const newAlerts = new Map(current.alerts);
      newAlerts.set(key, {
        ...alert,
        acknowledged: false,
        acknowledged_at: null,
      });

      alertStore.set({
        ...current,
        alerts: newAlerts,
      });
    }
  },

  /**
   * Update server connection state
   */
  updateServerConnection: (serverId: string, update: Partial<AlertServerConnection>) => {
    const current = alertStore.get();
    const existing = current.serverConnections[serverId] || {
      serverId,
      serverUrl: "",
      serverPort: 0,
      status: "disconnected" as const,
      lastConnected: null,
      lastError: null,
      connection: null,
    };

    alertStore.set({
      ...current,
      serverConnections: {
        ...current.serverConnections,
        [serverId]: {
          ...existing,
          ...update,
        },
      },
    });
  },

  /**
   * Set server connection as connected
   */
  setServerConnected: (serverId: string, connection: AlertWebSocketConnection) => {
    alertActions.updateServerConnection(serverId, {
      status: "connected",
      lastConnected: new Date().toISOString(),
      lastError: null,
      connection,
    });
  },

  /**
   * Set server connection as disconnected
   */
  setServerDisconnected: (serverId: string, error?: string) => {
    alertActions.updateServerConnection(serverId, {
      status: error ? "error" : "disconnected",
      lastError: error || null,
      connection: null,
    });
  },

  /**
   * Set server connection as connecting
   */
  setServerConnecting: (serverId: string, serverUrl: string, serverPort: number) => {
    alertActions.updateServerConnection(serverId, {
      serverUrl,
      serverPort,
      status: "connecting",
    });
  },

  /**
   * Toggle banner expanded state
   */
  toggleBanner: () => {
    const current = alertStore.get();
    alertStore.set({
      ...current,
      isBannerExpanded: !current.isBannerExpanded,
    });
  },

  /**
   * Set banner expanded state
   */
  setBannerExpanded: (expanded: boolean) => {
    alertStore.set({
      ...alertStore.get(),
      isBannerExpanded: expanded,
    });
  },

  /**
   * Clear all alerts for a server
   */
  clearServerAlerts: (serverId: string) => {
    const current = alertStore.get();
    const newAlerts = new Map(current.alerts);

    // Remove all alerts for this server
    for (const key of newAlerts.keys()) {
      if (key.startsWith(`${serverId}:`)) {
        newAlerts.delete(key);
      }
    }

    alertStore.set({
      ...current,
      alerts: newAlerts,
    });
  },

  /**
   * Clear all alerts and connections
   */
  clearAll: () => {
    // Close all connections
    const current = alertStore.get();
    for (const conn of Object.values(current.serverConnections)) {
      if (conn.connection) {
        conn.connection.close();
      }
    }

    alertStore.set({
      alerts: new Map(),
      serverConnections: {},
      isLoading: false,
      lastUpdated: null,
      error: null,
      isBannerExpanded: false,
    });
  },

  /**
   * Close all WebSocket connections
   */
  closeAllConnections: () => {
    const current = alertStore.get();
    for (const conn of Object.values(current.serverConnections)) {
      if (conn.connection) {
        conn.connection.close();
      }
    }

    // Update all connections to disconnected
    const newConnections: Record<string, AlertServerConnection> = {};
    for (const [id, conn] of Object.entries(current.serverConnections)) {
      newConnections[id] = {
        ...conn,
        status: "disconnected",
        connection: null,
      };
    }

    alertStore.set({
      ...current,
      serverConnections: newConnections,
    });
  },
};
