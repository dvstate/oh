import { atom } from "nanostores";
import type { Mission } from "../types";
import type { ActiveMissionState } from "../lib/active-mission-service";
import type { ServerHealthInfo, HealthCheckData } from "../lib/odyssey-health-client";

export interface ServerActivationState {
  serverId: string;
  status: "activating" | "active" | "failed" | "deactivating";
  lastHealthCheck: string | null;
  error?: string;
  isLoading?: boolean;
}

export interface DashboardState {
  id: string;
  name: string;
  isOpen: boolean;
  isCollapsed: boolean;
  healthData: HealthCheckData[];
  lastUpdated: string;
}

export interface ActiveMissionStore {
  activeMission: Mission | null;
  activatedAt: string | null;
  state: "NO_ACTIVE_MISSION" | "ACTIVATING_MISSION" | "ACTIVATED_MISSION" | "DEACTIVATING_MISSION";
  lastStateUpdate: string | null;
  serverStates: Record<string, ServerActivationState>;
  dashboardStates: Record<string, DashboardState>;
  healthData: Record<string, HealthCheckData[]>;
  isActivating: boolean;
  isDeactivating: boolean;
  error: string | null;
}

// Active Mission Store
export const activeMissionStore = atom<ActiveMissionStore>({
  activeMission: null,
  activatedAt: null,
  state: "NO_ACTIVE_MISSION",
  lastStateUpdate: null,
  serverStates: {},
  dashboardStates: {},
  healthData: {},
  isActivating: false,
  isDeactivating: false,
  error: null,
});

// Actions
export const activeMissionActions = {
  setActiveMission: (
    mission: Mission | null,
    activatedAt: string | null = null,
    state?: "NO_ACTIVE_MISSION" | "ACTIVATING_MISSION" | "ACTIVATED_MISSION" | "DEACTIVATING_MISSION",
  ) => {
    const newState = state || (mission ? "ACTIVATED_MISSION" : "NO_ACTIVE_MISSION");
    activeMissionStore.set({
      ...activeMissionStore.get(),
      activeMission: mission,
      activatedAt,
      state: newState,
      lastStateUpdate: new Date().toISOString(),
      error: null,
    });
  },

  setState: (state: "NO_ACTIVE_MISSION" | "ACTIVATING_MISSION" | "ACTIVATED_MISSION" | "DEACTIVATING_MISSION") => {
    activeMissionStore.set({
      ...activeMissionStore.get(),
      state,
      lastStateUpdate: new Date().toISOString(),
      // Update convenience flags based on state
      isActivating: state === "ACTIVATING_MISSION",
      isDeactivating: state === "DEACTIVATING_MISSION",
    });
  },

  setActivating: (isActivating: boolean) => {
    activeMissionStore.set({
      ...activeMissionStore.get(),
      isActivating,
      error: isActivating ? null : activeMissionStore.get().error,
    });
  },

  setDeactivating: (isDeactivating: boolean) => {
    activeMissionStore.set({
      ...activeMissionStore.get(),
      isDeactivating,
      error: isDeactivating ? null : activeMissionStore.get().error,
    });
  },

  setError: (error: string | null) => {
    activeMissionStore.set({
      ...activeMissionStore.get(),
      error,
      // Only reset loading states when setting an error, not when clearing
      ...(error ? { isActivating: false, isDeactivating: false } : {}),
    });
  },

  updateServerState: (serverId: string, state: Partial<ServerActivationState>) => {
    const current = activeMissionStore.get();
    activeMissionStore.set({
      ...current,
      serverStates: {
        ...current.serverStates,
        [serverId]: {
          ...current.serverStates[serverId],
          serverId,
          ...state,
        },
      },
    });
  },

  setServerLoading: (serverId: string, isLoading: boolean) => {
    const current = activeMissionStore.get();
    activeMissionStore.set({
      ...current,
      serverStates: {
        ...current.serverStates,
        [serverId]: {
          ...current.serverStates[serverId],
          serverId,
          isLoading,
        },
      },
    });
  },

  updateHealthData: (serverId: string, data: HealthCheckData[]) => {
    const current = activeMissionStore.get();
    activeMissionStore.set({
      ...current,
      healthData: {
        ...current.healthData,
        [serverId]: data,
      },
    });
  },

  addDashboard: (dashboardId: string, name: string) => {
    const current = activeMissionStore.get();
    activeMissionStore.set({
      ...current,
      dashboardStates: {
        ...current.dashboardStates,
        [dashboardId]: {
          id: dashboardId,
          name,
          isOpen: true,
          isCollapsed: false,
          healthData: [],
          lastUpdated: new Date().toISOString(),
        },
      },
    });
  },

  removeDashboard: (dashboardId: string) => {
    const current = activeMissionStore.get();
    const { [dashboardId]: removed, ...remaining } = current.dashboardStates;
    activeMissionStore.set({
      ...current,
      dashboardStates: remaining,
    });
  },

  toggleDashboard: (dashboardId: string) => {
    const current = activeMissionStore.get();
    const dashboard = current.dashboardStates[dashboardId];
    if (dashboard) {
      activeMissionStore.set({
        ...current,
        dashboardStates: {
          ...current.dashboardStates,
          [dashboardId]: {
            ...dashboard,
            isOpen: !dashboard.isOpen,
          },
        },
      });
    }
  },

  collapseDashboard: (dashboardId: string) => {
    const current = activeMissionStore.get();
    const dashboard = current.dashboardStates[dashboardId];
    if (dashboard) {
      activeMissionStore.set({
        ...current,
        dashboardStates: {
          ...current.dashboardStates,
          [dashboardId]: {
            ...dashboard,
            isCollapsed: !dashboard.isCollapsed,
          },
        },
      });
    }
  },

  clearAll: () => {
    activeMissionStore.set({
      activeMission: null,
      activatedAt: null,
      state: "NO_ACTIVE_MISSION",
      lastStateUpdate: new Date().toISOString(),
      serverStates: {},
      dashboardStates: {},
      healthData: {},
      isActivating: false,
      isDeactivating: false,
      error: null,
    });
  },
};
