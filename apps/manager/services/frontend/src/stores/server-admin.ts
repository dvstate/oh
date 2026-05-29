import { atom } from "nanostores";
import type { ServerConnection, ManagerConfig, PublisherConfig, ServerAdminState } from "../types";

export const serverAdminState = atom<ServerAdminState>({
  servers: [],
  activeServerId: null,
  managers: {},
  publishers: {},
  isLoading: false,
  error: null,
});

// Actions
export const setServers = (servers: ServerConnection[]) => {
  serverAdminState.set({
    ...serverAdminState.get(),
    servers,
  });
};

export const addServer = (server: ServerConnection) => {
  const current = serverAdminState.get();
  serverAdminState.set({
    ...current,
    servers: [...current.servers, server],
  });
};

export const updateServer = (serverId: string, updates: Partial<ServerConnection>) => {
  const current = serverAdminState.get();
  const updatedServers = current.servers.map((server) => (server.id === serverId ? { ...server, ...updates } : server));
  serverAdminState.set({
    ...current,
    servers: updatedServers,
  });
};

export const removeServer = (serverId: string) => {
  const current = serverAdminState.get();
  const updatedServers = current.servers.filter((server) => server.id !== serverId);
  const { [serverId]: removedManagers, ...remainingManagers } = current.managers;
  const { [serverId]: removedPublishers, ...remainingPublishers } = current.publishers;

  serverAdminState.set({
    ...current,
    servers: updatedServers,
    activeServerId: current.activeServerId === serverId ? null : current.activeServerId,
    managers: remainingManagers,
    publishers: remainingPublishers,
  });

  // Update localStorage
  saveServersToStorage();
};

export const clearAllServers = () => {
  serverAdminState.set({
    ...serverAdminState.get(),
    servers: [],
    activeServerId: null,
    managers: {},
    publishers: {},
  });

  // Update localStorage
  saveServersToStorage();
};

export const setActiveServer = (serverId: string | null) => {
  serverAdminState.set({
    ...serverAdminState.get(),
    activeServerId: serverId,
  });
};

export const setServerManagers = (serverId: string, managers: ManagerConfig[]) => {
  const current = serverAdminState.get();
  serverAdminState.set({
    ...current,
    managers: {
      ...current.managers,
      [serverId]: managers,
    },
  });
};

export const addServerManager = (serverId: string, manager: ManagerConfig) => {
  const current = serverAdminState.get();
  const currentManagers = current.managers[serverId] || [];
  serverAdminState.set({
    ...current,
    managers: {
      ...current.managers,
      [serverId]: [...currentManagers, manager],
    },
  });
};

export const updateServerManager = (serverId: string, managerId: string, updates: Partial<ManagerConfig>) => {
  const current = serverAdminState.get();
  const currentManagers = current.managers[serverId] || [];
  const updatedManagers = currentManagers.map((manager) =>
    manager.id === managerId ? { ...manager, ...updates } : manager,
  );
  serverAdminState.set({
    ...current,
    managers: {
      ...current.managers,
      [serverId]: updatedManagers,
    },
  });
};

export const removeServerManager = (serverId: string, managerId: string) => {
  const current = serverAdminState.get();
  const currentManagers = current.managers[serverId] || [];
  const updatedManagers = currentManagers.filter((manager) => manager.id !== managerId);
  serverAdminState.set({
    ...current,
    managers: {
      ...current.managers,
      [serverId]: updatedManagers,
    },
  });
};

export const setServerPublishers = (serverId: string, publishers: PublisherConfig[]) => {
  const current = serverAdminState.get();
  serverAdminState.set({
    ...current,
    publishers: {
      ...current.publishers,
      [serverId]: publishers,
    },
  });
};

export const addServerPublisher = (serverId: string, publisher: PublisherConfig) => {
  const current = serverAdminState.get();
  const currentPublishers = current.publishers[serverId] || [];
  serverAdminState.set({
    ...current,
    publishers: {
      ...current.publishers,
      [serverId]: [...currentPublishers, publisher],
    },
  });
};

export const updateServerPublisher = (serverId: string, publisherId: string, updates: Partial<PublisherConfig>) => {
  const current = serverAdminState.get();
  const currentPublishers = current.publishers[serverId] || [];
  const updatedPublishers = currentPublishers.map((publisher) =>
    publisher.id === publisherId ? { ...publisher, ...updates } : publisher,
  );
  serverAdminState.set({
    ...current,
    publishers: {
      ...current.publishers,
      [serverId]: updatedPublishers,
    },
  });
};

export const removeServerPublisher = (serverId: string, publisherId: string) => {
  const current = serverAdminState.get();
  const currentPublishers = current.publishers[serverId] || [];
  const updatedPublishers = currentPublishers.filter((publisher) => publisher.id !== publisherId);
  serverAdminState.set({
    ...current,
    publishers: {
      ...current.publishers,
      [serverId]: updatedPublishers,
    },
  });
};

export const setLoading = (isLoading: boolean) => {
  serverAdminState.set({
    ...serverAdminState.get(),
    isLoading,
  });
};

export const setError = (error: string | null) => {
  serverAdminState.set({
    ...serverAdminState.get(),
    error,
  });
};

// Utility functions
export const getActiveServer = (): ServerConnection | null => {
  const state = serverAdminState.get();
  if (!state.activeServerId) return null;
  return state.servers.find((server) => server.id === state.activeServerId) || null;
};

export const getServerManagers = (serverId: string): ManagerConfig[] => {
  const state = serverAdminState.get();
  return state.managers[serverId] || [];
};

export const getServerPublishers = (serverId: string): PublisherConfig[] => {
  const state = serverAdminState.get();
  return state.publishers[serverId] || [];
};

// Persistence functions
export const saveServersToStorage = () => {
  const state = serverAdminState.get();
  try {
    localStorage.setItem("odyssey-servers", JSON.stringify(state.servers));
  } catch (error) {
    console.error("Failed to save servers to localStorage:", error);
  }
};

export const loadServersFromStorage = () => {
  try {
    const savedServers = localStorage.getItem("odyssey-servers");
    if (savedServers) {
      const servers = JSON.parse(savedServers) as ServerConnection[];
      setServers(servers);
      return servers;
    }
  } catch (error) {
    console.error("Failed to load servers from localStorage:", error);
  }
  return [];
};

// Initialize store with saved data
loadServersFromStorage();
