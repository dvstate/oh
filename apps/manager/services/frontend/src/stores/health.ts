import { atom } from "nanostores";
import type { HealthState, HealthServer } from "../types";
import { config } from "../config";

// Health state store
export const healthStore = atom<HealthState>({
  servers: [],
  selectedServer: null,
  refreshInterval: config.health.refreshInterval,
  lastRefresh: null,
});

// Health actions
export const setServers = (servers: HealthServer[]) => {
  healthStore.set({
    ...healthStore.get(),
    servers,
    lastRefresh: new Date().toISOString(),
  });
};

export const addServer = (server: HealthServer) => {
  const currentState = healthStore.get();
  healthStore.set({
    ...currentState,
    servers: [...currentState.servers, server],
  });
};

export const updateServer = (serverId: string, updatedServer: Partial<HealthServer>) => {
  const currentState = healthStore.get();
  const updatedServers = currentState.servers.map((server) =>
    server.id === serverId ? { ...server, ...updatedServer } : server,
  );

  healthStore.set({
    ...currentState,
    servers: updatedServers,
    lastRefresh: new Date().toISOString(),
  });
};

export const removeServer = (serverId: string) => {
  const currentState = healthStore.get();
  const filteredServers = currentState.servers.filter((server) => server.id !== serverId);

  healthStore.set({
    ...currentState,
    servers: filteredServers,
    selectedServer: currentState.selectedServer === serverId ? null : currentState.selectedServer,
  });
};

export const setSelectedServer = (serverId: string | null) => {
  healthStore.set({
    ...healthStore.get(),
    selectedServer: serverId,
  });
};

export const setRefreshInterval = (interval: number) => {
  healthStore.set({
    ...healthStore.get(),
    refreshInterval: interval,
  });
};

export const refreshHealthData = async () => {
  // This will be implemented when API integration is added
  // For now, just update the last refresh timestamp
  healthStore.set({
    ...healthStore.get(),
    lastRefresh: new Date().toISOString(),
  });
};

// Helper functions
export const getServerById = (serverId: string): HealthServer | undefined => {
  const currentState = healthStore.get();
  return currentState.servers.find((server) => server.id === serverId);
};

export const getHealthyServersCount = (): number => {
  const currentState = healthStore.get();
  return currentState.servers.filter((server) => server.status === "healthy").length;
};

export const getWarningServersCount = (): number => {
  const currentState = healthStore.get();
  return currentState.servers.filter((server) => server.status === "warning").length;
};

export const getCriticalServersCount = (): number => {
  const currentState = healthStore.get();
  return currentState.servers.filter((server) => server.status === "critical").length;
};

export const getOverallHealthStatus = () => {
  const currentState = healthStore.get();
  const servers = currentState.servers;

  if (servers.length === 0) return "unknown";

  const hasCritical = servers.some((server) => server.status === "critical");
  const hasWarning = servers.some((server) => server.status === "warning");

  if (hasCritical) return "critical";
  if (hasWarning) return "warning";
  return "healthy";
};
