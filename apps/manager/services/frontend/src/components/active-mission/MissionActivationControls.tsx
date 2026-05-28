import React, { useState, useEffect } from "react";
import { useStore } from "@nanostores/react";
import { FiPlay, FiSquare, FiLoader, FiAlertCircle, FiCheckCircle, FiChevronDown, FiTarget } from "react-icons/fi";
import type { Mission } from "../../types";
import { activeMissionStore, activeMissionActions } from "../../stores/active-mission";
import { missionState, missionActions } from "../../stores/missions";
import { ActiveMissionService } from "../../lib/active-mission-service";
import { OdysseyHealthClient } from "../../lib/odyssey-health-client";
import { authState, authActions } from "../../stores/auth";
import { createServerMission } from "../../util/server-mission-utils";
import logger from "../../lib/logger";
import ServerDropdown from "./ServerDropdown";

interface MissionActivationControlsProps {
  onMissionActivated?: (mission: Mission) => void;
  onMissionDeactivated?: () => void;
}

const MissionActivationControls: React.FC<MissionActivationControlsProps> = ({
  onMissionActivated,
  onMissionDeactivated,
}) => {
  const activeMissionState = useStore(activeMissionStore);
  const missions = useStore(missionState);
  const auth = useStore(authState);
  const [selectedMissionId, setSelectedMissionId] = useState<string>("");
  const [showMissionDropdown, setShowMissionDropdown] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState<"activate" | "deactivate" | null>(null);
  const [showForceDeactivation, setShowForceDeactivation] = useState(false);
  const [deactivationTimeoutId, setDeactivationTimeoutId] = useState<NodeJS.Timeout | null>(null);

  const authService = authActions.getAuthService();
  const activeMissionService = new ActiveMissionService(authService);

  // Get the currently active mission
  const activeMission = activeMissionState.activeMission;

  // Get the selected mission for activation
  const selectedMission = missions.missions.find((m) => m.id === selectedMissionId) || null;

  // Determine which mission to work with
  const currentMission = activeMission || selectedMission;

  const isActivated = !!activeMission;
  const isActivating = activeMissionState.isActivating;
  const hasServers = currentMission?.servers && currentMission.servers.length > 0;

  // Initialize missions on component mount
  useEffect(() => {
    if (auth.isAuthenticated && missions.missions.length === 0 && !missions.isLoading) {
      missionActions.init();
    }
  }, [auth.isAuthenticated, missions.missions.length, missions.isLoading]);

  // Refresh server status periodically and retry failed activation/deactivation
  useEffect(() => {
    const currentState = activeMissionStore.get();
    const isDeactivating = currentState.state === "DEACTIVATING_MISSION" || currentState.isDeactivating;

    if (!currentMission || !auth.isAuthenticated || (!isActivated && !isActivating && !isDeactivating)) return;

    const refreshServerStatusAndRetry = async () => {
      const servers = currentMission.servers || [];
      const latestState = activeMissionStore.get();
      const currentIsDeactivating = latestState.state === "DEACTIVATING_MISSION" || latestState.isDeactivating;

      for (const server of servers) {
        const serverId = `${server.url}:${server.port}`;
        const serverState = latestState.serverStates[serverId];

        try {
          const client = new OdysseyHealthClient(server.url, server.port, authService);
          const healthInfo = await client.getServerHealth();

          if (healthInfo) {
            // Check if our mission is active on this server
            const ourMissionActive = healthInfo.missions?.some((m: any) => m.mission === currentMission.id);
            const hasDifferentMission = healthInfo.missions && healthInfo.missions.length > 0 && !ourMissionActive;
            const hasHealthError = healthInfo.health.status !== "healthy";
            const noMissionActive = !healthInfo.missions || healthInfo.missions.length === 0;

            // Handle deactivation retry
            if (currentIsDeactivating) {
              if (noMissionActive || !ourMissionActive) {
                // Server has no mission or different mission - we're done with this server
                activeMissionActions.updateServerState(serverId, {
                  status: "active", // Server is fine
                  lastHealthCheck: healthInfo.health.lastChecked,
                  error: undefined,
                  isLoading: false,
                });
              } else {
                // Our mission is still active - retry deactivation
                if (serverState?.status === "failed" || serverState?.status === "deactivating") {
                  logger.info("Retrying deactivation on server", { serverId, missionId: currentMission.id });

                  try {
                    await client.deactivateMission();

                    activeMissionActions.updateServerState(serverId, {
                      status: "active", // Server is fine, mission deactivated
                      lastHealthCheck: new Date().toISOString(),
                      error: undefined,
                      isLoading: false,
                    });

                    logger.info("Retry deactivation successful", { serverId });

                    // Check if all servers are now deactivated
                    checkAndCompleteDeactivation();
                  } catch (deactivationError) {
                    const errorMsg = deactivationError instanceof Error ? deactivationError.message : "Unknown error";

                    // Check if this is "no active mission" - that's actually success
                    if (isNoActiveMissionError(errorMsg)) {
                      logger.info("Server reports no active mission during retry - treating as success", {
                        serverId,
                      });
                      activeMissionActions.updateServerState(serverId, {
                        status: "active",
                        lastHealthCheck: new Date().toISOString(),
                        error: undefined,
                        isLoading: false,
                      });
                      checkAndCompleteDeactivation();
                    } else {
                      logger.error("Retry deactivation failed", { serverId, error: errorMsg });
                      activeMissionActions.updateServerState(serverId, {
                        status: "failed",
                        error: errorMsg,
                        lastHealthCheck: new Date().toISOString(),
                        isLoading: false,
                      });
                    }
                  }
                }
              }
            }
            // Handle activation/activated state
            else if (ourMissionActive) {
              // Our mission is active on this server - all good
              activeMissionActions.updateServerState(serverId, {
                status: "active",
                lastHealthCheck: healthInfo.health.lastChecked,
                error: hasHealthError ? healthInfo.health.messages?.[0] : undefined,
              });
            } else if (isActivating || latestState.state === "ACTIVATING_MISSION") {
              // We're activating but this server doesn't have our mission
              // Check if we should retry activation
              if (serverState?.status === "failed" || !serverState?.status || serverState?.status === "activating") {
                logger.info("Retrying activation on server", { serverId, missionId: currentMission.id });

                try {
                  // If a different mission is active, deactivate it first
                  if (hasDifferentMission) {
                    logger.info("Deactivating different mission before retry", {
                      serverId,
                      currentMission: healthInfo.missions[0].mission,
                    });
                    await client.deactivateMission();
                  }

                  // Activate our mission
                  const serverMission = createServerMission(currentMission, server.id);
                  await client.activateMission(serverMission);

                  activeMissionActions.updateServerState(serverId, {
                    status: "active",
                    lastHealthCheck: new Date().toISOString(),
                    error: undefined,
                  });

                  logger.info("Retry activation successful", { serverId, missionId: currentMission.id });

                  // Check if all servers are now active
                  checkAndUpdateOverallActivationState();
                } catch (activationError) {
                  const errorMsg = activationError instanceof Error ? activationError.message : "Unknown error";
                  logger.error("Retry activation failed", { serverId, error: errorMsg });
                  activeMissionActions.updateServerState(serverId, {
                    status: "failed",
                    error: errorMsg,
                    lastHealthCheck: new Date().toISOString(),
                  });
                }
              }
            } else {
              // We're supposed to be activated but this server doesn't have our mission
              // Mark as needing attention
              activeMissionActions.updateServerState(serverId, {
                status: "failed",
                lastHealthCheck: healthInfo.health.lastChecked,
                error: hasDifferentMission
                  ? `Different mission active: ${healthInfo.missions[0].mission}`
                  : "Mission not active on server",
              });
            }
          } else {
            // Server didn't respond - mark as unreachable
            activeMissionActions.updateServerState(serverId, {
              status: "failed",
              error: "Server unreachable",
            });
          }
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : "Unknown error";
          activeMissionActions.updateServerState(serverId, {
            status: "failed",
            error: errorMessage,
          });
        }
      }
    };

    // Helper to check if all servers are active and update overall state
    const checkAndUpdateOverallActivationState = async () => {
      const latestState = activeMissionStore.get();
      const servers = currentMission.servers || [];
      const allActive = servers.every((server) => {
        const serverId = `${server.url}:${server.port}`;
        return latestState.serverStates[serverId]?.status === "active";
      });

      if (allActive && latestState.state === "ACTIVATING_MISSION") {
        logger.info("All servers now active, transitioning to ACTIVATED state");
        try {
          await activeMissionService.updateState("ACTIVATED_MISSION");
          activeMissionActions.setState("ACTIVATED_MISSION");
        } catch (error) {
          logger.error("Failed to update state to ACTIVATED", { error });
        }
      }
    };

    // Helper to check if all servers are deactivated and complete the process
    const checkAndCompleteDeactivation = async () => {
      const latestState = activeMissionStore.get();
      const servers = currentMission.servers || [];

      // Check if all servers are now in a good state (not failed)
      const allDeactivated = servers.every((server) => {
        const serverId = `${server.url}:${server.port}`;
        const state = latestState.serverStates[serverId];
        // Consider "active" as success (server is healthy, just no mission)
        return state?.status === "active";
      });

      if (allDeactivated && latestState.state === "DEACTIVATING_MISSION") {
        logger.info("All servers now deactivated, completing deactivation");
        try {
          // Clear backend state
          try {
            await activeMissionService.clearActiveMission();
          } catch (clearError) {
            const errorMsg = clearError instanceof Error ? clearError.message : "Unknown error";
            if (!isNoActiveMissionError(errorMsg)) {
              throw clearError;
            }
          }

          // Clear local state
          activeMissionActions.clearAll();
          onMissionDeactivated?.();

          logger.info("Deactivation completed via retry");
        } catch (error) {
          logger.error("Failed to complete deactivation", { error });
        }
      }
    };

    // Helper to check if error is "no active mission"
    const isNoActiveMissionError = (errorMessage: string): boolean => {
      const noMissionPatterns = [
        "no active mission",
        "not found",
        "404",
        "no mission",
        "mission not active",
        "nothing to deactivate",
      ];
      const lowerMessage = errorMessage.toLowerCase();
      return noMissionPatterns.some((pattern) => lowerMessage.includes(pattern));
    };

    // Initial refresh
    refreshServerStatusAndRetry();

    // Set up periodic refresh and retry every 10 seconds
    const interval = setInterval(refreshServerStatusAndRetry, 10000);

    return () => clearInterval(interval);
  }, [currentMission, auth.isAuthenticated, authService, isActivated, isActivating, activeMissionState.state]);

  const handleActivateMission = async () => {
    if (!selectedMission || !auth.isAuthenticated) {
      logger.error("Cannot activate mission: missing mission or not authenticated");
      return;
    }

    // Close modal immediately for better UX
    setShowConfirmDialog(null);

    try {
      // Set backend to ACTIVATING state FIRST
      logger.info("Setting backend state to ACTIVATING", { missionId: selectedMission.id });
      const backendResult = await activeMissionService.setActiveMission(selectedMission.id);

      // Update local state to match backend
      activeMissionActions.setActiveMission(selectedMission, backendResult.activatedAt, "ACTIVATING_MISSION");
      activeMissionActions.setState("ACTIVATING_MISSION");
      onMissionActivated?.(selectedMission);

      logger.info("Mission set to activating state", { missionId: selectedMission.id });

      // Background server activation
      const servers = selectedMission.servers || [];
      if (servers.length > 0) {
        logger.info("Starting background server activation", { serverCount: servers.length });

        // Activate servers in background (don't await)
        activateServersInBackground(selectedMission, servers).then(async (allSuccessful) => {
          // Update backend to ACTIVATED state when complete
          if (allSuccessful) {
            try {
              await activeMissionService.updateState("ACTIVATED_MISSION");
              activeMissionActions.setState("ACTIVATED_MISSION");
              logger.info("All servers activated successfully, state set to ACTIVATED");
            } catch (error) {
              logger.error("Failed to update state to ACTIVATED", { error });
              activeMissionActions.setError("Mission activated but state update failed");
            }
          } else {
            logger.warn("Some servers failed to activate");
            // Keep in ACTIVATING state if some servers failed
            // User can see individual server status and retry or deactivate
          }
        });
      } else {
        // No servers, immediately set to ACTIVATED
        await activeMissionService.updateState("ACTIVATED_MISSION");
        activeMissionActions.setState("ACTIVATED_MISSION");
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      logger.error("Failed to activate mission", { error: errorMessage });
      activeMissionActions.setError(`Failed to activate mission: ${errorMessage}`);
      activeMissionActions.setState("NO_ACTIVE_MISSION");
    }
  };

  // Background server activation function - returns true if all successful
  const activateServersInBackground = async (mission: Mission, servers: any[]): Promise<boolean> => {
    let allSuccessful = true;

    for (const server of servers) {
      const serverId = `${server.url}:${server.port}`;

      try {
        activeMissionActions.updateServerState(serverId, {
          status: "activating",
          lastHealthCheck: null,
          error: undefined,
          isLoading: true,
        });

        const client = new OdysseyHealthClient(server.url, server.port, authService);
        const serverMission = createServerMission(mission, server.id);

        // Check server status before attempting activation
        const healthInfo = await client.getServerHealth();

        if (healthInfo?.missions) {
          const activeMissions = healthInfo.missions;
          const hasSameMission = activeMissions.some((m: any) => m.mission === mission.id);
          const hasDifferentMission = activeMissions.length > 0 && !hasSameMission;

          if (hasSameMission) {
            // Our mission is already active - skip activation
            logger.info("Mission already active on server", { serverId, missionId: mission.id });
            activeMissionActions.updateServerState(serverId, {
              status: "active",
              lastHealthCheck: new Date().toISOString(),
              isLoading: false,
            });
            continue;
          }

          if (hasDifferentMission) {
            // Different mission is active - deactivate it first
            logger.info("Deactivating different mission on server", {
              serverId,
              currentMission: activeMissions[0].mission,
            });
            try {
              await client.deactivateMission();
            } catch (deactivateError) {
              logger.error("Failed to deactivate old mission", { serverId, error: deactivateError });
              // Continue anyway - activation might still work
            }
          }
        }

        // Activate the mission
        await client.activateMission(serverMission);

        activeMissionActions.updateServerState(serverId, {
          status: "active",
          lastHealthCheck: new Date().toISOString(),
          isLoading: false,
        });

        logger.info("Mission activated on server", { serverId, missionId: serverMission.id });
      } catch (error) {
        allSuccessful = false;
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        logger.error("Failed to activate mission on server", { serverId, error: errorMessage });

        activeMissionActions.updateServerState(serverId, {
          status: "failed",
          error: errorMessage,
          isLoading: false,
        });
      }
    }

    return allSuccessful;
  };

  const handleCancelActivation = async () => {
    logger.info("Activation cancellation started");

    // Immediate UI response - close modal and show deactivating state
    setShowConfirmDialog(null);
    activeMissionActions.setDeactivating(true);
    activeMissionActions.setError(null);

    try {
      // Cancel activation by clearing the activating state and resetting to mission selection
      logger.info("Canceling activation process");

      // Clear any ongoing server activation processes
      const servers = selectedMission?.servers || [];
      for (const server of servers) {
        const serverId = `${server.url}:${server.port}`;
        activeMissionActions.updateServerState(serverId, {
          status: "failed",
          error: "Activation canceled by user",
        });
      }

      // Reset to initial state
      activeMissionActions.clearAll();
      setSelectedMissionId("");

      logger.info("Activation canceled successfully");
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      logger.error("Failed to cancel activation", { error: errorMessage });
      activeMissionActions.setError(`Failed to cancel activation: ${errorMessage}`);
      activeMissionActions.setDeactivating(false);
    }
  };

  const handleDeactivateMission = async () => {
    // Check if we're canceling activation or deactivating an active mission
    if (isActivating) {
      return handleCancelActivation();
    }

    if (!activeMission || !auth.isAuthenticated) {
      logger.error("Cannot deactivate mission: missing mission or not authenticated");
      return;
    }

    logger.info("Deactivation started");

    // Close modal immediately
    setShowConfirmDialog(null);

    try {
      // Try to set backend to DEACTIVATING state
      // This may fail if the local backend doesn't have an active mission - that's OK
      logger.info("Setting backend state to DEACTIVATING");
      try {
        await activeMissionService.updateState("DEACTIVATING_MISSION");
        logger.info("Backend state set to DEACTIVATING");
      } catch (backendError) {
        const errorMessage = backendError instanceof Error ? backendError.message : "Unknown error";
        // Check if this is a "no active mission" error from the local backend
        if (isNoActiveMissionError(errorMessage)) {
          logger.info("Local backend has no active mission - proceeding with remote server deactivation", {
            error: errorMessage,
          });
          // This is OK - the local backend is already in the cleared state
          // We still need to deactivate the remote servers and clean up local UI state
        } else {
          // This is a real error - re-throw it
          throw backendError;
        }
      }

      // Update local UI state regardless of backend result
      activeMissionActions.setState("DEACTIVATING_MISSION");

      // Deactivate servers with timeout
      const servers = activeMission.servers || [];
      if (servers.length > 0) {
        try {
          await deactivateServersWithTimeout(activeMission, servers);
          logger.info("All servers deactivated successfully");
        } catch (error) {
          logger.error("Server deactivation failed or timed out", {
            error: error instanceof Error ? error.message : error,
          });
          // Continue to show force option, but don't clear backend yet
          return;
        }
      }

      // Only clear backend after all servers confirm OR force deactivation
      await completeLocalDeactivation(activeMission);
    } catch (error) {
      logger.error("Deactivation process failed", { error: error instanceof Error ? error.message : error });
      activeMissionActions.setError(`Deactivation failed: ${error instanceof Error ? error.message : "Unknown error"}`);
      // Keep in DEACTIVATING state on error
    }
  };

  /**
   * Check if an error message indicates "no active mission" on the remote server.
   * This is NOT an error - it means the server is already in the desired deactivated state.
   */
  const isNoActiveMissionError = (errorMessage: string): boolean => {
    const noMissionPatterns = [
      "no active mission",
      "not found",
      "404",
      "no mission",
      "mission not active",
      "nothing to deactivate",
    ];
    const lowerMessage = errorMessage.toLowerCase();
    return noMissionPatterns.some((pattern) => lowerMessage.includes(pattern));
  };

  // Enhanced server deactivation with timeout and force option
  const deactivateServersWithTimeout = async (mission: Mission, servers: any[]): Promise<void> => {
    return new Promise((resolve, reject) => {
      let completedServers = 0;
      let hasRealErrors = false; // Only true for actual errors, not "no active mission"

      // Set up 10-second timeout for force deactivation option (fallback for slow servers)
      const timeoutId = setTimeout(() => {
        logger.warning("Server deactivation timeout reached, showing force option");
        setShowForceDeactivation(true);
      }, 10000);

      setDeactivationTimeoutId(timeoutId);

      const checkCompletion = () => {
        if (completedServers === servers.length) {
          clearTimeout(timeoutId);
          setDeactivationTimeoutId(null);
          if (hasRealErrors) {
            // Show force deactivation immediately when there are errors
            // (don't wait for the 10-second timeout)
            setShowForceDeactivation(true);
            reject(new Error("Some servers failed to deactivate"));
          } else {
            resolve();
          }
        }
      };

      // Deactivate each server
      servers.forEach(async (server) => {
        const serverId = `${server.url}:${server.port}`;

        try {
          activeMissionActions.updateServerState(serverId, {
            status: "deactivating",
            isLoading: true,
          });

          const client = new OdysseyHealthClient(server.url, server.port, authService);
          await client.deactivateMission();

          activeMissionActions.updateServerState(serverId, {
            status: "active",
            lastHealthCheck: new Date().toISOString(),
            isLoading: false,
          });

          logger.info("Mission deactivated on server", { serverId });
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : "Unknown error";

          // Check if this is a "no active mission" response - treat as SUCCESS
          if (isNoActiveMissionError(errorMessage)) {
            logger.info("Server reports no active mission - treating as already deactivated", {
              serverId,
              response: errorMessage,
            });

            // This is actually success - the server is already in the deactivated state
            activeMissionActions.updateServerState(serverId, {
              status: "active", // Server is fine, just no mission was active
              lastHealthCheck: new Date().toISOString(),
              isLoading: false,
              error: undefined, // Clear any previous error
            });
          } else {
            // This is a real error (network issue, server error, etc.)
            logger.error("Failed to deactivate mission on server", { serverId, error: errorMessage });
            hasRealErrors = true;

            activeMissionActions.updateServerState(serverId, {
              status: "failed",
              error: errorMessage,
              isLoading: false,
            });
          }
        } finally {
          completedServers++;
          checkCompletion();
        }
      });
    });
  };

  // Force deactivation handler
  const handleForceDeactivation = async () => {
    logger.info("Force deactivation initiated");
    setShowForceDeactivation(false);

    // Clear any pending timeout
    if (deactivationTimeoutId) {
      clearTimeout(deactivationTimeoutId);
      setDeactivationTimeoutId(null);
    }

    // Force clear backend state immediately
    if (activeMission) {
      try {
        logger.info("Force clearing backend state");
        await activeMissionService.clearActiveMission();

        // Clear local state
        activeMissionActions.clearAll();
        onMissionDeactivated?.();

        logger.info("Force deactivation completed", { missionId: activeMission.id });
      } catch (error) {
        logger.error("Force deactivation failed", { error: error instanceof Error ? error.message : error });
        activeMissionActions.setError("Failed to force deactivate mission");
      }
    }
  };

  // Complete local deactivation process
  const completeLocalDeactivation = async (mission: Mission) => {
    try {
      logger.info("Clearing active mission in backend");

      // Try to clear backend state - may fail if already cleared
      try {
        await activeMissionService.clearActiveMission();
        logger.info("Backend state cleared successfully");
      } catch (backendError) {
        const errorMessage = backendError instanceof Error ? backendError.message : "Unknown error";
        // If the backend says "no active mission", that's fine - it's already cleared
        if (isNoActiveMissionError(errorMessage)) {
          logger.info("Backend already has no active mission - proceeding with local cleanup", {
            error: errorMessage,
          });
        } else {
          // This is a real error - re-throw it
          throw backendError;
        }
      }

      // Clear local state and reset UI
      activeMissionActions.clearAll();
      setShowForceDeactivation(false);

      if (deactivationTimeoutId) {
        clearTimeout(deactivationTimeoutId);
        setDeactivationTimeoutId(null);
      }

      onMissionDeactivated?.();
      logger.info("Mission deactivation completed", { missionId: mission.id });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      logger.error("Failed to clear active mission locally", { error: errorMessage });
      activeMissionActions.setError(`Failed to deactivate mission: ${errorMessage}`);
      activeMissionActions.setState("DEACTIVATING_MISSION"); // Keep in DEACTIVATING on error
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow">
      <div className="px-6 py-4">
        {!isActivated && !isActivating ? (
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">Select Mission</h2>
            <div className="flex items-center space-x-3">
              <div className="flex-1">
                <div className="relative">
                  <button
                    onClick={() => setShowMissionDropdown(!showMissionDropdown)}
                    className="relative w-full bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm pl-3 pr-10 py-2 text-left cursor-default focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                  >
                    <span className="block truncate">
                      {selectedMission ? selectedMission.name : "Choose a mission..."}
                    </span>
                    <span className="absolute inset-y-0 right-0 flex items-center pr-2 pointer-events-none">
                      <FiChevronDown className="h-5 w-5 text-gray-400" />
                    </span>
                  </button>

                  {showMissionDropdown && (
                    <div className="absolute z-10 mt-1 w-full bg-white dark:bg-gray-700 shadow-lg max-h-60 rounded-md py-1 text-base ring-1 ring-black ring-opacity-5 overflow-auto focus:outline-none sm:text-sm">
                      {missions.missions.length === 0 ? (
                        <div className="px-3 py-2 text-gray-500 dark:text-gray-400">No missions available</div>
                      ) : (
                        missions.missions.map((mission) => (
                          <button
                            key={mission.id}
                            onClick={() => {
                              setSelectedMissionId(mission.id);
                              setShowMissionDropdown(false);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-gray-600 focus:outline-none focus:bg-gray-100 dark:focus:bg-gray-600"
                          >
                            <div className="flex justify-between">
                              <span className="text-gray-900 dark:text-white">{mission.name}</span>
                              <span className="text-xs text-gray-500 dark:text-gray-400">
                                {mission.servers?.length || 0} servers
                              </span>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex-shrink-0">
                <button
                  onClick={() => setShowConfirmDialog("activate")}
                  disabled={!selectedMission || !hasServers || activeMissionState.isActivating}
                  className="inline-flex items-center px-3 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {activeMissionState.isActivating ? (
                    <FiLoader className="animate-spin -ml-1 mr-2 h-4 w-4" />
                  ) : (
                    <FiPlay className="-ml-1 mr-2 h-4 w-4" />
                  )}
                  {activeMissionState.isActivating ? "Activating..." : "Activate"}
                </button>
              </div>
            </div>
          </div>
        ) : isActivating ? (
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center space-x-2">
                <FiTarget className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                  {selectedMission?.name || "Activating Mission"}
                </h2>
              </div>
              <div className="flex items-center space-x-4 mt-1">
                <span className="text-xs text-blue-600 dark:text-blue-400">Activation in progress...</span>
              </div>
            </div>
            <div className="flex-shrink-0 flex items-center space-x-2">
              <button
                disabled={true}
                className="inline-flex items-center px-3 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-green-600 opacity-50 cursor-not-allowed transition-colors"
              >
                <FiLoader className="animate-spin -ml-1 mr-2 h-4 w-4" />
                Activating...
              </button>
              <button
                onClick={() => setShowConfirmDialog("deactivate")}
                className="inline-flex items-center px-3 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 transition-colors"
              >
                <FiSquare className="-ml-1 mr-2 h-4 w-4" />
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center space-x-2">
                <FiTarget className="h-5 w-5 text-green-600 dark:text-green-400" />
                <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                  {activeMission?.name || "Active Mission"}
                </h2>
              </div>
              <div className="flex items-center space-x-4 mt-1">
                {activeMissionState.activatedAt && (
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    Activated: {new Date(activeMissionState.activatedAt).toLocaleString()}
                  </span>
                )}
                {activeMission && (
                  <span className="text-xs text-gray-600 dark:text-gray-300">
                    Servers: {activeMission.servers?.length || 0}
                  </span>
                )}
              </div>
            </div>
            <div className="flex-shrink-0 flex items-center space-x-2">
              <button
                onClick={() => setShowConfirmDialog("deactivate")}
                disabled={activeMissionState.isDeactivating}
                className="inline-flex items-center px-3 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {activeMissionState.isDeactivating ? (
                  <FiLoader className="animate-spin -ml-1 mr-2 h-4 w-4" />
                ) : (
                  <FiSquare className="-ml-1 mr-2 h-4 w-4" />
                )}
                {activeMissionState.isDeactivating ? "Deactivating..." : "Deactivate"}
              </button>

              {/* Force Deactivation Button */}
              {showForceDeactivation && (
                <button
                  onClick={handleForceDeactivation}
                  className="inline-flex items-center px-3 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-orange-600 hover:bg-orange-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500 transition-colors"
                >
                  <FiAlertCircle className="-ml-1 mr-2 h-4 w-4" />
                  Force Deactivation
                </button>
              )}
            </div>
          </div>
        )}

        {/* Error Display */}
        {activeMissionState.error && (
          <div className="mt-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-md">
            <div className="flex items-center">
              <FiAlertCircle className="w-4 h-4 text-red-500 mr-2" />
              <span className="text-sm text-red-700 dark:text-red-400">{activeMissionState.error}</span>
            </div>
          </div>
        )}

        {/* Confirmation Dialogs */}
        {showConfirmDialog && (
          <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
            <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white dark:bg-gray-800">
              <div className="mt-3 text-center">
                <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-yellow-100 dark:bg-yellow-900/20">
                  <FiAlertCircle className="h-6 w-6 text-yellow-600 dark:text-yellow-400" />
                </div>
                <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-white mt-4">
                  {showConfirmDialog === "activate"
                    ? "Activate Mission"
                    : isActivating
                      ? "Cancel Activation"
                      : "Deactivate Mission"}
                </h3>
                <div className="mt-2 px-7 py-3">
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    {showConfirmDialog === "activate"
                      ? `Are you sure you want to activate "${
                          selectedMission?.name
                        }"? This will activate the mission on all ${
                          selectedMission?.servers?.length || 0
                        } configured servers.`
                      : isActivating
                        ? `Are you sure you want to cancel the activation of "${selectedMission?.name}"? This will stop the activation process and return to mission selection.`
                        : `Are you sure you want to deactivate "${activeMission?.name}"? This will stop all monitoring and data collection.`}
                  </p>
                </div>
                <div className="items-center px-4 py-3">
                  <div className="flex space-x-3">
                    <button
                      onClick={() => setShowConfirmDialog(null)}
                      className="px-4 py-2 bg-gray-500 text-white text-base font-medium rounded-md shadow-sm hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-gray-300 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={showConfirmDialog === "activate" ? handleActivateMission : handleDeactivateMission}
                      className={`px-4 py-2 text-white text-base font-medium rounded-md shadow-sm focus:outline-none focus:ring-2 transition-colors ${
                        showConfirmDialog === "activate"
                          ? "bg-green-600 hover:bg-green-700 focus:ring-green-300"
                          : "bg-red-600 hover:bg-red-700 focus:ring-red-300"
                      }`}
                    >
                      {showConfirmDialog === "activate"
                        ? "Activate"
                        : isActivating
                          ? "Cancel Activation"
                          : "Deactivate"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Server Status Dropdowns - Conditional Display */}
      {currentMission &&
        currentMission.servers &&
        currentMission.servers.length > 0 &&
        (isActivating || isActivated || activeMissionState.isDeactivating) && (
          <>
            {/* HR Separator */}
            <hr className="border-gray-200 dark:border-gray-700" />

            {/* Server Dropdowns Section */}
            <div className="px-6 py-4">
              <div className="flex flex-wrap gap-3">
                {currentMission.servers.map((server: any, index: number) => {
                  const serverId = `${server.url}:${server.port}`;
                  const serverState = activeMissionState.serverStates[serverId];

                  // Determine server status based on activation state and health
                  let status: "healthy" | "unhealthy" | "unreachable" | "unknown" = "unknown";

                  if (isActivating || activeMissionState.isDeactivating) {
                    // During activation/deactivation, show gray status regardless of health
                    status = "unknown";
                  } else if (isActivated && serverState) {
                    // Only show health-based colors when fully activated
                    switch (serverState.status) {
                      case "active":
                        // Check if health check is recent (within 15 seconds)
                        if (serverState.lastHealthCheck) {
                          const lastCheck = new Date(serverState.lastHealthCheck);
                          const now = new Date();
                          const ageInSeconds = (now.getTime() - lastCheck.getTime()) / 1000;
                          status = ageInSeconds <= 15 ? "healthy" : "unhealthy";
                        } else {
                          status = "unhealthy";
                        }
                        break;
                      case "failed":
                        status = "unreachable";
                        break;
                      case "activating":
                      case "deactivating":
                        status = "unknown";
                        break;
                    }
                  }

                  return (
                    <ServerDropdown
                      key={serverId}
                      server={server}
                      serverId={serverId}
                      status={status}
                      isActivated={isActivated}
                      lastHealthCheck={serverState?.lastHealthCheck || null}
                      error={serverState?.error}
                      isLoading={serverState?.isLoading || false}
                    />
                  );
                })}
              </div>
            </div>
          </>
        )}
    </div>
  );
};

export default MissionActivationControls;
