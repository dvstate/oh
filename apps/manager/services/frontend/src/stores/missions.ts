import { atom, computed } from "nanostores";
import type { Mission, MissionState, MissionCreateRequest, MissionUpdateRequest } from "../types";
import { MissionService } from "../lib/mission-service";
import { authActions } from "./auth";
import { config } from "../config";
import logger from "../lib/logger";

// Initialize mission service
const getMissionService = () => {
  const authService = authActions.getAuthService();
  return new MissionService(config.backend.baseUrl, authService);
};

// Active mission localStorage key
const ACTIVE_MISSION_KEY = "odyssey_active_mission";

// Mission state atom
export const missionState = atom<MissionState>({
  missions: [],
  activeMission: null,
  isLoading: false,
  error: null,
  isManaging: false,
});

// Computed values
export const missions = computed(missionState, (state) => state.missions);
export const activeMission = computed(missionState, (state) => state.activeMission);
export const isMissionLoading = computed(missionState, (state) => state.isLoading);
export const missionError = computed(missionState, (state) => state.error);
export const isManagingMissions = computed(missionState, (state) => state.isManaging);

// Helper functions
const getStoredActiveMission = (): Mission | null => {
  if (typeof window === "undefined") return null;

  try {
    const stored = localStorage.getItem(ACTIVE_MISSION_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch (error) {
    logger.warning("Failed to parse stored active mission", { error: error instanceof Error ? error.message : error });
    return null;
  }
};

const setStoredActiveMission = (mission: Mission | null): void => {
  if (typeof window === "undefined") return;

  try {
    if (mission) {
      localStorage.setItem(ACTIVE_MISSION_KEY, JSON.stringify(mission));
    } else {
      localStorage.removeItem(ACTIVE_MISSION_KEY);
    }
  } catch (error) {
    logger.warning("Failed to store active mission", { error: error instanceof Error ? error.message : error });
  }
};

// Actions
export const missionActions = {
  // Initialize mission state
  init: async () => {
    try {
      missionActions.setLoading(true);

      // Load missions from API
      const missionService = getMissionService();
      const fetchedMissions = await missionService.getMissions();

      // Get stored active mission
      const storedActiveMission = getStoredActiveMission();

      // Validate stored active mission still exists
      let validActiveMission: Mission | null = null;
      if (storedActiveMission) {
        validActiveMission = fetchedMissions.find((m) => m.id === storedActiveMission.id) || null;
      }

      // If no valid active mission and missions exist, don't auto-select
      // User must explicitly choose

      missionState.set({
        missions: fetchedMissions,
        activeMission: validActiveMission,
        isLoading: false,
        error: null,
        isManaging: false,
      });

      // Update localStorage with validated active mission
      setStoredActiveMission(validActiveMission);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to load missions";

      // Don't show "Failed to get missions" error for empty mission lists
      if (!errorMessage.includes("Failed to get missions")) {
        missionActions.setError(errorMessage);
      } else {
        // Clear error and set empty state
        missionState.set({
          missions: [],
          activeMission: null,
          isLoading: false,
          error: null,
          isManaging: false,
        });
      }
    }
  },

  // Set loading state
  setLoading: (loading: boolean) => {
    missionState.set({
      ...missionState.get(),
      isLoading: loading,
      error: loading ? null : missionState.get().error,
    });
  },

  // Set error state
  setError: (error: string | null) => {
    missionState.set({
      ...missionState.get(),
      error,
      isLoading: false,
    });
  },

  // Set management mode
  setManaging: (isManaging: boolean) => {
    missionState.set({
      ...missionState.get(),
      isManaging,
    });
  },

  // Set active mission
  setActiveMission: (mission: Mission | null) => {
    missionState.set({
      ...missionState.get(),
      activeMission: mission,
    });
    setStoredActiveMission(mission);
  },

  // Refresh missions from API
  refreshMissions: async () => {
    try {
      missionActions.setLoading(true);
      const missionService = getMissionService();
      const fetchedMissions = await missionService.getMissions();

      const currentState = missionState.get();

      // Validate current active mission still exists
      let validActiveMission = currentState.activeMission;
      if (validActiveMission) {
        validActiveMission = fetchedMissions.find((m) => m.id === validActiveMission!.id) || null;
      }

      missionState.set({
        ...currentState,
        missions: fetchedMissions,
        activeMission: validActiveMission,
        isLoading: false,
        error: null,
      });

      // Update localStorage
      setStoredActiveMission(validActiveMission);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to refresh missions";
      missionActions.setError(errorMessage);
    }
  },

  // Create mission
  createMission: async (data: MissionCreateRequest): Promise<Mission> => {
    try {
      missionActions.setError(null);
      const missionService = getMissionService();

      // Format mission ID to lowercase
      const formattedData = {
        ...data,
        id: missionService.formatMissionId(data.id),
        name: data.name.trim(),
      };

      const newMission = await missionService.createMission(formattedData);

      const currentState = missionState.get();
      const updatedMissions = [newMission, ...currentState.missions];

      missionState.set({
        ...currentState,
        missions: updatedMissions,
      });

      return newMission;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to create mission";
      missionActions.setError(errorMessage);
      throw error;
    }
  },

  // Update mission
  updateMission: async (id: string, data: MissionUpdateRequest): Promise<Mission> => {
    try {
      missionActions.setError(null);
      const missionService = getMissionService();

      // Prepare complete mission update data
      const updateData: MissionUpdateRequest = {
        id,
        name: data.name.trim(),
        description: data.description,
        servers: data.servers || [],
        dashboards: data.dashboards || [],
      };

      const updatedMission = await missionService.updateMission(id, updateData);

      const currentState = missionState.get();
      const updatedMissions = currentState.missions.map((mission) => (mission.id === id ? updatedMission : mission));

      // Update active mission if it was the one being updated
      const updatedActiveMission = currentState.activeMission?.id === id ? updatedMission : currentState.activeMission;

      missionState.set({
        ...currentState,
        missions: updatedMissions,
        activeMission: updatedActiveMission,
      });

      // Update localStorage if active mission was updated
      if (updatedActiveMission && updatedActiveMission.id === id) {
        setStoredActiveMission(updatedActiveMission);
      }

      return updatedMission;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to update mission";
      missionActions.setError(errorMessage);
      throw error;
    }
  },

  // Delete mission
  deleteMission: async (id: string): Promise<void> => {
    const currentState = missionState.get();

    // Prevent deleting active mission
    if (currentState.activeMission?.id === id) {
      throw new Error("Cannot delete the active mission. Please select a different mission first.");
    }

    try {
      missionActions.setError(null);
      const missionService = getMissionService();

      await missionService.deleteMission(id);

      const updatedMissions = currentState.missions.filter((mission) => mission.id !== id);

      missionState.set({
        ...currentState,
        missions: updatedMissions,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to delete mission";
      missionActions.setError(errorMessage);
      throw error;
    }
  },

  // Check if mission can be deleted (not active)
  canDeleteMission: (missionId: string): boolean => {
    const currentState = missionState.get();
    return currentState.activeMission?.id !== missionId;
  },

  // Check if user has an active mission selected
  hasActiveMission: (): boolean => {
    return missionState.get().activeMission !== null;
  },

  // Clear all mission state (for logout)
  clearMissions: () => {
    missionState.set({
      missions: [],
      activeMission: null,
      isLoading: false,
      error: null,
      isManaging: false,
    });
    setStoredActiveMission(null);
  },

  // Get mission service instance
  getMissionService,
};

// Initialize mission state when store is created (only on client)
if (typeof window !== "undefined") {
  // Initialize missions after auth is ready
  const initMissions = () => {
    const authService = authActions.getAuthService();
    if (authService.isAuthenticated()) {
      missionActions.init();
    }
  };

  // Initialize immediately if already authenticated
  initMissions();
}
