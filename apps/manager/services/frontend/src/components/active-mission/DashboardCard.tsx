import React, { useMemo, useCallback, useEffect } from "react";
import { useStore } from "@nanostores/react";
import { FiChevronDown, FiChevronUp, FiAlertCircle } from "react-icons/fi";
import type { Dashboard, Mission } from "../../types";
import { activeMissionStore, activeMissionActions } from "../../stores/active-mission";
import HealthCheckRow from "./HealthCheckRow";

interface DashboardCardProps {
  dashboard: Dashboard;
  mission: Mission;
}

const DashboardCard: React.FC<DashboardCardProps> = React.memo(({ dashboard, mission }) => {
  const activeMissionState = useStore(activeMissionStore);

  // Get collapse state from store or localStorage
  const isCollapsed = activeMissionState.dashboardStates[dashboard.id]?.isCollapsed ?? false;

  // Build efficient lookup map for health checks (only once per render)
  const healthCheckMap = useMemo(() => {
    const map = new Map<string, { server: any; healthCheck: any }>();
    mission.servers?.forEach((server) => {
      server.healthChecks?.forEach((hc) => {
        map.set(`${server.id}:${hc.id}`, { server, healthCheck: hc });
      });
    });
    return map;
  }, [mission.servers]);

  // Get health data for this dashboard's health checks
  const healthCheckData = useMemo(() => {
    return dashboard.healthCheckIds.map((ref) => {
      const key = `${ref.serverId}:${ref.healthCheckId}`;
      const details = healthCheckMap.get(key);

      // Find health data from store using the serverId from the mission configuration
      const serverHealthData = activeMissionState.healthData[ref.serverId] || [];
      const data = serverHealthData.find((hc) => hc.id === ref.healthCheckId);

      return {
        ...ref,
        details,
        value: data?.value ?? null,
        timestamp: data?.timestamp ?? null,
        sensorDataTimestamp: (data as any)?.sensor_data_timestamp ?? null,
        ruleEvaluation: (data as any)?.ruleEvaluation ?? null,
        ruleResults: (data as any)?.ruleResults ?? null,
      };
    });
  }, [dashboard.healthCheckIds, healthCheckMap, activeMissionState.healthData]);

  // Calculate if any BOOL checks have failed (for collapsed error indication)
  const hasErrors = useMemo(() => {
    return healthCheckData.some((hcData) => {
      if (!hcData.details) return false;
      const status = String(hcData.value);
      return status === "CRITICAL" || status === "WARNING";
    });
  }, [healthCheckData]);

  // Toggle collapse state
  const handleToggleCollapse = useCallback(() => {
    activeMissionActions.collapseDashboard(dashboard.id);
  }, [dashboard.id]);

  // Initialize dashboard in store if not present
  useEffect(() => {
    if (!activeMissionState.dashboardStates[dashboard.id]) {
      activeMissionActions.addDashboard(dashboard.id, dashboard.name);
    }
  }, [dashboard.id, dashboard.name, activeMissionState.dashboardStates]);

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-sm">
      {/* Header */}
      <div
        className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
        onClick={handleToggleCollapse}
      >
        <div className="flex items-center space-x-3 flex-1 min-w-0">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white truncate">{dashboard.name}</h3>
          {isCollapsed && hasErrors && (
            <div className="flex items-center space-x-1 text-red-600 dark:text-red-400 flex-shrink-0">
              <FiAlertCircle className="w-5 h-5" />
              <span className="text-sm font-medium">Issues Detected</span>
            </div>
          )}
          {isCollapsed && (
            <span className="text-sm text-gray-500 dark:text-gray-400">({healthCheckData.length} health checks)</span>
          )}
        </div>
        <button
          className="p-1 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
          aria-label={isCollapsed ? "Expand dashboard" : "Collapse dashboard"}
        >
          {isCollapsed ? <FiChevronDown className="w-5 h-5" /> : <FiChevronUp className="w-5 h-5" />}
        </button>
      </div>

      {/* Content */}
      {!isCollapsed && (
        <div className="border-t border-gray-200 dark:border-gray-700">
          {/* Description */}
          {dashboard.description && (
            <div className="px-4 py-3 bg-gray-50 dark:bg-gray-700/50 border-b border-gray-200 dark:border-gray-700">
              <p className="text-sm text-gray-600 dark:text-gray-400">{dashboard.description}</p>
            </div>
          )}

          {/* Health Checks */}
          <div className="p-4 space-y-3">
            {healthCheckData.length === 0 ? (
              <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                <p className="text-sm">No health checks configured for this dashboard.</p>
              </div>
            ) : (
              healthCheckData.map((hcData) => {
                if (!hcData.details) {
                  return (
                    <div
                      key={`${hcData.serverId}:${hcData.healthCheckId}`}
                      className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg"
                    >
                      <p className="text-sm text-red-800 dark:text-red-200">
                        Invalid health check reference: {hcData.serverId} / {hcData.healthCheckId}
                      </p>
                    </div>
                  );
                }

                const { server, healthCheck } = hcData.details;

                return (
                  <HealthCheckRow
                    key={`${hcData.serverId}:${hcData.healthCheckId}`}
                    healthCheck={healthCheck}
                    serverName={server.name}
                    value={hcData.value}
                    timestamp={hcData.timestamp}
                    sensorDataTimestamp={hcData.sensorDataTimestamp}
                    ruleEvaluation={hcData.ruleEvaluation}
                    ruleResults={hcData.ruleResults}
                  />
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
});

DashboardCard.displayName = "DashboardCard";

export default DashboardCard;
