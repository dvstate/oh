import { atom, computed } from "nanostores";
import type { AuthState, LoginResponse, LoginCredentials, RegisterCredentials, UserInfo } from "../types/auth";
import { AuthService } from "../lib/auth-service";
import { initializeUserSettingsService } from "../lib/user-settings-service";
import { initializeSettings } from "./settings";
import { config } from "../config";
import type { ApiResponse } from "../types";
import logger from "../lib/logger";

// Initialize auth service
const authService = new AuthService(config.backend.baseUrl);

// Auth state atom
export const authState = atom<AuthState>({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,
});

// Computed values
export const isAuthenticated = computed(authState, (state) => state.isAuthenticated);
export const currentUser = computed(authState, (state) => state.user);
export const authError = computed(authState, (state) => state.error);
export const isAuthLoading = computed(authState, (state) => state.isLoading);
export const isAdminStore = computed(authState, (state) => state.user?.user_group === "Admin" || false);

// Actions
export const authActions = {
  // Initialize authentication state from localStorage
  init: async () => {
    try {
      const user = authService.getUserInfo();
      if (user && authService.isAuthenticated()) {
        authState.set({
          user,
          isAuthenticated: true,
          isLoading: false,
          error: null,
        });

        // Initialize user settings service after successful authentication
        try {
          initializeUserSettingsService(authService);
          await initializeSettings();
        } catch (error) {
          logger.warning("Failed to initialize user settings", {
            error: error instanceof Error ? error.message : error,
          });
        }
      }
    } catch (error) {
      logger.warning("Failed to initialize auth state", { error: error instanceof Error ? error.message : error });
      authActions.clearAuth();
    }
  },

  // Set loading state
  setLoading: (loading: boolean) => {
    authState.set({
      ...authState.get(),
      isLoading: loading,
      error: loading ? null : authState.get().error,
    });
  },

  // Set error state
  setError: (error: string | null) => {
    authState.set({
      ...authState.get(),
      error,
      isLoading: false,
    });
  },

  // Clear authentication state
  clearAuth: () => {
    authState.set({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
    });
  },

  // Login action
  login: async (credentials: LoginCredentials): Promise<void> => {
    authActions.setLoading(true);

    try {
      const response = await authService.login(credentials);
      logger.auth("login", credentials.username, { success: true });

      if (response.data?.user) {
        authState.set({
          user: response.data.user,
          isAuthenticated: true,
          isLoading: false,
          error: null,
        });

        // Initialize user settings service after successful login
        try {
          initializeUserSettingsService(authService);
          await initializeSettings();
        } catch (error) {
          logger.warning("Failed to initialize user settings after login", {
            error: error instanceof Error ? error.message : error,
          });
        }
      } else {
        throw new Error("Invalid login response: missing user data");
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Login failed";
      logger.auth("login", credentials.username, { success: false, error: errorMessage });
      authActions.setError(errorMessage);
      throw error;
    }
  },

  // Register action (Register automatically logs in the user)
  register: async (credentials: RegisterCredentials): Promise<ApiResponse<LoginResponse>> => {
    authActions.setLoading(true);

    try {
      const loginResponse = await authService.register(credentials);
      logger.auth("register", credentials.username, { success: true });

      if (loginResponse.data?.user) {
        authState.set({
          user: loginResponse.data.user,
          isAuthenticated: true,
          isLoading: false,
          error: null,
        });
      } else {
        throw new Error("Invalid registration response: missing user data");
      }

      authActions.setLoading(false);
      return loginResponse;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Registration failed";
      logger.auth("register", credentials.username, { success: false, error: errorMessage });
      authActions.setError(errorMessage);
      throw error;
    }
  },

  // Logout action (JWT stateless operation)
  logout: async (): Promise<void> => {
    authActions.setLoading(true);

    try {
      await authService.logout();
      logger.auth("logout", authState.get().user?.username, { success: true });
    } catch (error) {
      logger.warning("JWT logout request failed", { error: error instanceof Error ? error.message : error });
    } finally {
      authActions.clearAuth();

      // Always redirect to login page after logout
      // JWT tokens are discarded client-side
      if (typeof window !== "undefined") {
        window.location.href = "/";
      }
    }
  },

  // Refresh user info
  refreshUser: async (): Promise<void> => {
    if (!authService.isAuthenticated()) {
      authActions.clearAuth();
      return;
    }

    authActions.setLoading(true);

    try {
      const user = await authService.getCurrentUser();

      authState.set({
        user,
        isAuthenticated: true,
        isLoading: false,
        error: null,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to refresh user info";

      if (errorMessage.includes("Authentication expired")) {
        authActions.clearAuth();
      } else {
        authActions.setError(errorMessage);
      }

      throw error;
    }
  },

  // Get auth service instance for authenticated requests
  getAuthService: () => authService,
};

// Initialize auth state on store creation
if (typeof window !== "undefined") {
  authActions.init();
}
