import React, { useState, useEffect, useRef } from "react";
import { useStore } from "@nanostores/react";
import { FiBarChart } from "react-icons/fi";
import type { Mission } from "../../types";
import MissionActivationControls from "./MissionActivationControls";
import DashboardCard from "./DashboardCard";
import AlertBanner from "../alerts/AlertBanner";
import { activeMissionStore, activeMissionActions } from "../../stores/active-mission";
import { alertActions } from "../../stores/alerts";
import { missionState, missionActions } from "../../stores/missions";
import { ActiveMissionService } from "../../lib/active-mission-service";
import { OdysseyHealthClient } from "../../lib/odyssey-health-client";
import { authState, authActions } from "../../stores/auth";
import { createServerMission } from "../../util/server-mission-utils";
import logger from "../../lib/logger";

// Configurable polling interval (seconds)
const HEALTH_DATA_POLL_INTERVAL = 5;

// LocalStorage key for dashboard collapse states
const DASHBOARD_COLLAPSE_STATE_KEY = "odyssey-dashboard-collapse-states";

interface ActiveMissionContentProps {
  activeMission: Mission | null;
  isLoading: boolean;
}

const ActiveMissionContent: React.FC<ActiveMissionContentProps> = ({ activeMission, isLoading }) => {
  const activeMissionState = useStore(activeMissionStore);
  const missions = useStore(missionState);
  const auth = useStore(authState);
  const [currentMission, setCurrentMission] = useState<Mission | null>(activeMission);
  const [isInitializing, setIsInitializing] = useState(true);

  // Ref to track if initialization has completed - prevents re-initialization on effect re-runs
  const hasInitialized = useRef(false);

  const authService = authActions.getAuthService();
  const activeMissionService = new ActiveMissionService(authService);

  // Sync currentMission with store's activeMission
  useEffect(() => {
    setCurrentMission(activeMissionState.activeMission);
  }, [activeMissionState.activeMission]);

  // Health data polling effect
  useEffect(() => {
    // Use mission from store instead of local state
    const mission = activeMissionState.activeMission;

    // Debug logging for conditions
    logger.info("Health data polling effect triggered", {
      state: activeMissionState.state,
      hasMission: !!mission,
      hasManagerId: !!auth.user?.managerId,
      hasUsername: !!auth.user?.username,
      managerId: auth.user?.managerId,
      username: auth.user?.username,
      missionId: mission?.id,
    });

    // Only poll when we have an active mission and auth info
    if (!mission || !auth.user?.managerId || !auth.user?.username) {
      logger.info("Health data polling skipped - conditions not met", {
        hasMission: !!mission,
        hasManagerId: !!auth.user?.managerId,
        hasUsername: !!auth.user?.username,
      });
      return;
    }

    logger.info("Starting health data polling", {
      managerId: auth.user.managerId,
      userId: auth.user.username,
      missionId: mission.id,
      serverCount: mission.servers?.length || 0,
    });

    const { managerId, username: userId } = auth.user;
    const servers = mission.servers || [];

    // Initial fetch
    const fetchHealthData = async () => {
      logger.info("Fetching health data from servers", { serverCount: servers.length });

      for (const server of servers) {
        try {
          logger.info("Fetching health data from server", {
            serverId: server.id,
            url: server.url,
            port: server.port,
            managerId,
            userId,
          });

          const client = new OdysseyHealthClient(server.url, server.port, authService);
          const response = await client.getMissionHealthChecks(managerId, userId);

          logger.info("Health data response received", {
            serverId: server.id,
            hasResponse: !!response,
            healthCheckCount: response?.healthChecks?.length || 0,
          });

          if (response?.healthChecks) {
            // Map server status to local status format
            const mapStatus = (serverStatus: string): "healthy" | "warning" | "critical" | "unknown" => {
              switch (serverStatus) {
                case "HEALTHY":
                  return "healthy";
                case "DEGRADED":
                case "WARNING":
                  return "warning";
                case "CRITICAL":
                  return "critical";
                default:
                  return "unknown";
              }
            };

            // Map to HealthCheckData format (using camelCase field names from API)
            // Pass status string directly as value - HealthCheckRow expects HEALTHY/DEGRADED/WARNING/CRITICAL
            // Include full rule results for expandable details view
            const healthData = response.healthChecks.map((hc) => ({
              id: hc.healthCheckId,
              value: hc.status, // Pass status directly - HealthCheckRow renders based on this string
              timestamp: hc.scoredAt,
              sensor_data_timestamp: hc.sensorDataTimestamp,
              status: mapStatus(hc.status),
              ruleEvaluation: hc.ruleEvaluation,
              ruleResults: hc.ruleResults,
            }));

            logger.info("Updating health data in store", {
              serverId: server.id,
              healthCheckCount: healthData.length,
              healthCheckIds: healthData.map((h: { id: string }) => h.id),
            });
            // Use server.id as key - matches the serverId in mission configuration
            activeMissionActions.updateHealthData(server.id, healthData);
          }
        } catch (error) {
          logger.error("Failed to fetch health data", {
            server: `${server.url}:${server.port}`,
            error: error instanceof Error ? error.message : error,
          });
        }
      }
    };

    // Initial fetch
    fetchHealthData();

    // Set up polling interval
    const interval = setInterval(fetchHealthData, HEALTH_DATA_POLL_INTERVAL * 1000);

    return () => {
      logger.info("Cleaning up health data polling interval");
      clearInterval(interval);
    };
  }, [activeMissionState.activeMission, auth.user?.managerId, auth.user?.username, authService]);

  // Load collapse states from localStorage on mount
  useEffect(() => {
    if (!currentMission) return;

    try {
      const saved = localStorage.getItem(DASHBOARD_COLLAPSE_STATE_KEY);
      if (saved) {
        const states = JSON.parse(saved);
        // Apply saved states to store
        Object.entries(states).forEach(([dashboardId, isCollapsed]) => {
          if (typeof isCollapsed === "boolean") {
            // Initialize dashboard if not present
            if (!activeMissionState.dashboardStates[dashboardId]) {
              const dashboard = currentMission.dashboards.find((d) => d.id === dashboardId);
              if (dashboard) {
                activeMissionActions.addDashboard(dashboardId, dashboard.name);
              }
            }
            // Set collapse state
            if (isCollapsed) {
              activeMissionActions.collapseDashboard(dashboardId);
            }
          }
        });
      }
    } catch (error) {
      logger.error("Failed to load dashboard collapse states", { error });
    }
  }, [currentMission]);

  // Save collapse states to localStorage (debounced)
  useEffect(() => {
    if (!currentMission) return;

    const timer = setTimeout(() => {
      try {
        const states: Record<string, boolean> = {};
        Object.entries(activeMissionState.dashboardStates).forEach(([id, state]) => {
          states[id] = state.isCollapsed;
        });
        localStorage.setItem(DASHBOARD_COLLAPSE_STATE_KEY, JSON.stringify(states));
      } catch (error) {
        logger.error("Failed to save dashboard collapse states", { error });
      }
    }, 500); // Debounce 500ms

    return () => clearTimeout(timer);
  }, [activeMissionState.dashboardStates, currentMission]);

  // Single initialization effect - runs once when authenticated and missions are loaded
  useEffect(() => {
    const initializeActiveMission = async () => {
      logger.info("Initialization effect triggered", {
        isAuthenticated: auth.isAuthenticated,
        isLoading: missions.isLoading,
        missionCount: missions.missions.length,
        hasInitialized: hasInitialized.current,
      });

      // Skip if already initialized - prevents re-initialization on effect re-runs
      if (hasInitialized.current) {
        logger.info("Already initialized - skipping");
        return;
      }

      // Wait for authentication - can't initialize without it
      if (!auth.isAuthenticated) {
        logger.info("Waiting for authentication");
        return; // Keep isInitializing true - we're still waiting
      }

      // Wait for missions to finish loading
      if (missions.isLoading) {
        logger.info("Waiting for missions to load");
        return; // Keep isInitializing true - we're still waiting
      }

      // Missions loaded but list is empty - show the UI (mission selector shows "no missions")
      if (missions.missions.length === 0) {
        logger.info("No missions available - showing mission selector");
        activeMissionActions.setState("NO_ACTIVE_MISSION");
        hasInitialized.current = true;
        setIsInitializing(false);
        return;
      }

      logger.info("Starting initialization");
      // Note: isInitializing is already true from initial state, no need to set it again

      try {
        // Query backend for active mission - this is the source of truth
        const backendActiveMission = await activeMissionService.getActiveMission();

        // No active mission - show selector and clear any stale local state
        if (!backendActiveMission || !backendActiveMission.missionId) {
          activeMissionActions.setState("NO_ACTIVE_MISSION");
          // Clear any stale localStorage mission
          missionActions.setActiveMission(null);
          hasInitialized.current = true;
          setIsInitializing(false);
          logger.info("No active mission in backend - cleared local state");
          return;
        }

        logger.info("Backend reports active mission", {
          missionId: backendActiveMission.missionId,
          state: backendActiveMission.state,
        });

        // Find the full mission object in loaded missions
        const mission = missions.missions.find((m) => m.id === backendActiveMission.missionId);

        if (!mission) {
          logger.warn("Mission not found in loaded missions", { missionId: backendActiveMission.missionId });
          hasInitialized.current = true;
          setIsInitializing(false);
          return;
        }

        // Set as active in local state
        activeMissionActions.setActiveMission(mission, backendActiveMission.activatedAt, backendActiveMission.state);
        setCurrentMission(mission);

        // Mark initialization complete FIRST - show UI immediately
        hasInitialized.current = true;
        setIsInitializing(false);
        logger.info("Active mission initialized", { missionId: mission.id, state: backendActiveMission.state });

        // THEN check server status in background - don't block UI for unreachable servers
        // This runs async without awaiting so the UI shows immediately
        handleActivationState(mission, backendActiveMission.state);
      } catch (error) {
        logger.error("Failed to initialize active mission", {
          error: error instanceof Error ? error.message : error,
        });
        activeMissionActions.setState("NO_ACTIVE_MISSION");
        hasInitialized.current = true;
        setIsInitializing(false);
      }
    };

    initializeActiveMission();
  }, [auth.isAuthenticated, missions.isLoading, missions.missions.length]);

  // Handle activation state - query servers and resume activation if needed
  const handleActivationState = async (mission: Mission, state: string) => {
    const servers = mission.servers || [];
    if (servers.length === 0) return;

    let allActive = true;

    for (const server of servers) {
      const serverId = `${server.url}:${server.port}`;

      try {
        const client = new OdysseyHealthClient(server.url, server.port, authService);
        const healthInfo = await client.getServerHealth();

        if (!healthInfo?.missions) {
          activeMissionActions.updateServerState(serverId, {
            status: "failed",
            error: "Server unreachable",
          });
          allActive = false;
          continue;
        }

        const hasSameMission = healthInfo.missions.some((m: any) => m.mission === mission.id);

        if (hasSameMission) {
          // Mission is active on this server
          activeMissionActions.updateServerState(serverId, {
            status: "active",
            lastHealthCheck: healthInfo.health.lastChecked,
          });
        } else {
          // Mission not active on this server
          allActive = false;

          if (state === "ACTIVATING_MISSION") {
            // Resume activation on this server
            logger.info("Resuming activation on server", { serverId, missionId: mission.id });

            try {
              // Check if different mission is active and deactivate if needed
              if (healthInfo.missions.length > 0) {
                logger.info("Deactivating existing mission on server", {
                  serverId,
                  currentMission: healthInfo.missions[0].mission,
                });
                await client.deactivateMission();
              }

              // Activate our mission
              const serverMission = createServerMission(mission, server.id);
              await client.activateMission(serverMission);

              activeMissionActions.updateServerState(serverId, {
                status: "active",
                lastHealthCheck: new Date().toISOString(),
              });

              logger.info("Successfully activated mission on server", { serverId, missionId: mission.id });
            } catch (error) {
              logger.error("Failed to activate mission on server", {
                serverId,
                error: error instanceof Error ? error.message : error,
              });
              activeMissionActions.updateServerState(serverId, {
                status: "failed",
                error: error instanceof Error ? error.message : "Activation failed",
              });
            }
          } else {
            // Not activating - just mark as failed
            activeMissionActions.updateServerState(serverId, {
              status: "failed",
              error:
                healthInfo.missions.length > 0
                  ? `Different mission active: ${healthInfo.missions[0].mission}`
                  : "No mission active",
            });
          }
        }
      } catch (error) {
        logger.error("Failed to query server", {
          serverId,
          error: error instanceof Error ? error.message : error,
        });
        activeMissionActions.updateServerState(serverId, {
          status: "failed",
          error: error instanceof Error ? error.message : "Query failed",
        });
        allActive = false;
      }
    }

    // Update state based on server status
    if (allActive) {
      // All servers are active - ensure state is ACTIVATED_MISSION
      if (state !== "ACTIVATED_MISSION") {
        try {
          await activeMissionService.updateState("ACTIVATED_MISSION");
          activeMissionActions.setState("ACTIVATED_MISSION");
          logger.info("All servers activated, state set to ACTIVATED");
        } catch (error) {
          logger.error("Failed to update state to ACTIVATED", { error });
        }
      }
    } else {
      // Some servers are not active - transition to ACTIVATING_MISSION to trigger retry
      // This handles the case where the user was previously in ACTIVATED_MISSION state
      // but some servers no longer have the mission (e.g., server restart, external deactivation)
      if (state === "ACTIVATED_MISSION") {
        logger.info("Some servers missing mission, transitioning to ACTIVATING state to trigger retry");
        try {
          await activeMissionService.updateState("ACTIVATING_MISSION");
          activeMissionActions.setState("ACTIVATING_MISSION");
          logger.info("State set to ACTIVATING_MISSION for retry");
        } catch (error) {
          logger.error("Failed to update state to ACTIVATING", { error });
          // Even if backend update fails, set local state to trigger retry
          activeMissionActions.setState("ACTIVATING_MISSION");
        }
      }
    }
  };

  // Show loading state during initialization
  // Note: Only use isInitializing (local state), not isLoading (prop from parent)
  // The initialization effect already handles waiting for auth and missions to load
  if (isInitializing) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-gray-200 dark:bg-gray-700 rounded w-1/4"></div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-32 bg-gray-200 dark:bg-gray-700 rounded-lg"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Mission Activation Controls */}
      <MissionActivationControls
        onMissionActivated={(mission) => {
          logger.info("Mission activated callback", { missionId: mission.id });
          activeMissionActions.setActiveMission(mission, new Date().toISOString(), "ACTIVATED_MISSION");
          setCurrentMission(mission);
        }}
        onMissionDeactivated={() => {
          logger.info("Mission deactivated callback");
          activeMissionActions.clearAll();
          alertActions.clearAll(); // Clear alerts when mission is deactivated
          missionActions.setActiveMission(null); // Clear localStorage
          setCurrentMission(null);
        }}
      />

      {/* Alert Banner - shows unacknowledged alerts */}
      {currentMission && <AlertBanner mission={currentMission} />}

      {/* Health Dashboards */}
      {currentMission && currentMission.dashboards && currentMission.dashboards.length > 0 ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Health Dashboards</h2>
            <span className="text-sm text-gray-500 dark:text-gray-400">
              {currentMission.dashboards.length} dashboard{currentMission.dashboards.length !== 1 ? "s" : ""}
            </span>
          </div>
          {currentMission.dashboards.map((dashboard) => (
            <DashboardCard key={dashboard.id} dashboard={dashboard} mission={currentMission} />
          ))}
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow">
          <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Health Dashboards</h2>
          </div>
          <div className="p-6">
            <div className="text-center py-8">
              <FiBarChart className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">No Dashboards Configured</h3>
              <p className="text-gray-500 dark:text-gray-400 mb-4">
                Add dashboards to your mission configuration to start monitoring health checks.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ActiveMissionContent;
