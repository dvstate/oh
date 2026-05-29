import { atom } from "nanostores";
import type { SettingsState, AppSettings, SettingsOdysseyServer, SettingsSection } from "../types";
import type { UserSettings } from "../lib/user-settings-service";
import { getUserSettingsService } from "../lib/user-settings-service";
import logger from "../lib/logger";

// Default settings - now only contains servers array (general settings come from backend)
const defaultSettings: AppSettings = {
  general: {
    refreshInterval: 30000, // 30 seconds
    autoRefresh: true,
  },
  servers: [],
};

// Settings state atom
export const settingsState = atom<SettingsState>({
  activeSection: "general",
  isLoading: false,
  hasUnsavedChanges: false,
  settings: defaultSettings,
});

// Actions
export const settingsActions = {
  // Load settings from backend and localStorage
  async loadSettings() {
    settingsState.set({
      ...settingsState.get(),
      isLoading: true,
    });

    try {
      let generalSettings: UserSettings;
      let servers: SettingsOdysseyServer[] = [];

      // Load general settings from backend API
      try {
        const userSettingsService = getUserSettingsService();
        generalSettings = await userSettingsService.getUserSettings();
      } catch (error) {
        logger.error("Failed to load general settings from backend", {
          error: error instanceof Error ? error.message : error,
        });
        // Use defaults if backend fails
        generalSettings = {
          refreshInterval: 30000,
          autoRefresh: true,
        };
      }

      // Load servers from localStorage (temporary - servers will be moved to missions)
      try {
        const savedServers = localStorage.getItem("odyssey-settings-servers");
        if (savedServers) {
          const parsedServers = JSON.parse(savedServers);
          if (Array.isArray(parsedServers)) {
            servers = parsedServers;
          }
        }
      } catch (error) {
        logger.error("Failed to load servers from localStorage", {
          error: error instanceof Error ? error.message : error,
        });
        servers = [];
      }

      settingsState.set({
        ...settingsState.get(),
        settings: {
          general: generalSettings,
          servers: servers,
        },
        isLoading: false,
      });
    } catch (error) {
      logger.error("Failed to load settings", { error: error instanceof Error ? error.message : error });
      settingsState.set({
        ...settingsState.get(),
        settings: defaultSettings,
        isLoading: false,
      });
    }
  },

  // Save settings to backend and localStorage
  async saveSettings() {
    settingsState.set({
      ...settingsState.get(),
      isLoading: true,
    });

    try {
      const currentSettings = settingsState.get().settings;

      // Save general settings to backend API
      try {
        const userSettingsService = getUserSettingsService();
        await userSettingsService.updateUserSettings(currentSettings.general);
      } catch (error) {
        logger.error("Failed to save general settings to backend", {
          error: error instanceof Error ? error.message : error,
        });
        throw error; // Re-throw to prevent marking as saved
      }

      // Save servers to localStorage (temporary - servers will be moved to missions)
      try {
        localStorage.setItem("odyssey-settings-servers", JSON.stringify(currentSettings.servers));
      } catch (error) {
        logger.error("Failed to save servers to localStorage", {
          error: error instanceof Error ? error.message : error,
        });
        // Don't throw here as general settings were saved successfully
      }

      settingsState.set({
        ...settingsState.get(),
        hasUnsavedChanges: false,
        isLoading: false,
      });
    } catch (error) {
      logger.error("Failed to save settings", { error: error instanceof Error ? error.message : error });
      settingsState.set({
        ...settingsState.get(),
        isLoading: false,
      });
      throw error; // Re-throw so UI can handle the error
    }
  },

  // Set active section
  setActiveSection(section: SettingsSection) {
    settingsState.set({
      ...settingsState.get(),
      activeSection: section,
    });
  },

  // Update general settings
  updateGeneralSettings(updates: Partial<AppSettings["general"]>) {
    const current = settingsState.get();
    settingsState.set({
      ...current,
      hasUnsavedChanges: true,
      settings: {
        ...current.settings,
        general: {
          ...current.settings.general,
          ...updates,
        },
      },
    });
  },

  // Reset general settings to defaults
  async resetGeneralSettings() {
    settingsState.set({
      ...settingsState.get(),
      isLoading: true,
    });

    try {
      const userSettingsService = getUserSettingsService();
      const defaultGeneralSettings = await userSettingsService.resetUserSettings();

      const current = settingsState.get();
      settingsState.set({
        ...current,
        settings: {
          ...current.settings,
          general: defaultGeneralSettings,
        },
        hasUnsavedChanges: false,
        isLoading: false,
      });
    } catch (error) {
      logger.error("Failed to reset general settings", { error: error instanceof Error ? error.message : error });
      settingsState.set({
        ...settingsState.get(),
        isLoading: false,
      });
      throw error;
    }
  },

  // Generate server ID from name
  generateServerId(name: string): string {
    return name
      .toLowerCase()
      .replace(/\s+/g, "_")
      .replace(/[^a-zA-Z0-9_-]/g, "");
  },

  // Check if server ID is unique
  isServerIdUnique(id: string, excludeServerId?: string): boolean {
    const current = settingsState.get();
    return !current.settings.servers.some((server) => server.id === id && server.id !== excludeServerId);
  },

  // Add server
  addServer(server: Omit<SettingsOdysseyServer, "id"> & { id?: string }) {
    const current = settingsState.get();

    // Use provided ID or generate from name
    let serverId = server.id || this.generateServerId(server.name);

    // Ensure uniqueness by appending number if needed
    let counter = 1;
    const baseId = serverId;
    while (!this.isServerIdUnique(serverId)) {
      serverId = `${baseId}_${counter}`;
      counter++;
    }

    const newServer: SettingsOdysseyServer = {
      ...server,
      id: serverId,
    };

    settingsState.set({
      ...current,
      hasUnsavedChanges: true,
      settings: {
        ...current.settings,
        servers: [...current.settings.servers, newServer],
      },
    });
  },

  // Update server
  updateServer(serverId: string, updates: Partial<SettingsOdysseyServer>) {
    const current = settingsState.get();

    // If updating the ID, ensure it's unique
    if (updates.id && updates.id !== serverId) {
      if (!this.isServerIdUnique(updates.id, serverId)) {
        throw new Error(`Server ID "${updates.id}" is already in use`);
      }
    }

    settingsState.set({
      ...current,
      hasUnsavedChanges: true,
      settings: {
        ...current.settings,
        servers: current.settings.servers.map((server) =>
          server.id === serverId ? { ...server, ...updates } : server,
        ),
      },
    });
  },

  // Remove server
  removeServer(serverId: string) {
    const current = settingsState.get();
    settingsState.set({
      ...current,
      hasUnsavedChanges: true,
      settings: {
        ...current.settings,
        servers: current.settings.servers.filter((server) => server.id !== serverId),
      },
    });
  },

  // Reset to defaults
  async resetToDefaults() {
    settingsState.set({
      ...settingsState.get(),
      isLoading: true,
    });

    try {
      // Reset general settings via backend
      const userSettingsService = getUserSettingsService();
      const defaultGeneralSettings = await userSettingsService.resetUserSettings();

      // Reset servers to empty array
      localStorage.removeItem("odyssey-settings-servers");

      settingsState.set({
        ...settingsState.get(),
        settings: {
          general: defaultGeneralSettings,
          servers: [],
        },
        hasUnsavedChanges: false,
        isLoading: false,
      });
    } catch (error) {
      logger.error("Failed to reset settings", { error: error instanceof Error ? error.message : error });
      settingsState.set({
        ...settingsState.get(),
        isLoading: false,
      });
      throw error;
    }
  },

  // Import settings
  async importSettings(importedSettings: AppSettings) {
    settingsState.set({
      ...settingsState.get(),
      isLoading: true,
    });

    try {
      // Import general settings to backend
      const userSettingsService = getUserSettingsService();
      await userSettingsService.updateUserSettings(importedSettings.general);

      // Import servers to localStorage
      localStorage.setItem("odyssey-settings-servers", JSON.stringify(importedSettings.servers));

      settingsState.set({
        ...settingsState.get(),
        settings: importedSettings,
        hasUnsavedChanges: false,
        isLoading: false,
      });
    } catch (error) {
      logger.error("Failed to import settings", { error: error instanceof Error ? error.message : error });
      settingsState.set({
        ...settingsState.get(),
        isLoading: false,
      });
      throw error;
    }
  },

  // Discard changes
  async discardChanges() {
    // Reload from storage and reset unsaved changes flag
    await this.loadSettings();
    settingsState.set({
      ...settingsState.get(),
      hasUnsavedChanges: false,
    });
  },
};

// Initialize settings on store creation
// Note: This will be called after UserSettingsService is initialized
export const initializeSettings = async () => {
  if (typeof window !== "undefined") {
    try {
      await settingsActions.loadSettings();
    } catch (error) {
      logger.error("Failed to initialize settings", { error: error instanceof Error ? error.message : error });
    }
  }
};
