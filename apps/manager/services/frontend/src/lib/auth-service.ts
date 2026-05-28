import type {
  LoginCredentials,
  RegisterCredentials,
  LoginResponse,
  UserInfo,
  CreateUserRequest,
  AdminApiResponse,
  UserGroup,
} from "../types/auth";
import { config } from "../config";
import type { ApiResponse } from "../types";
import logger from "./logger";

export class AuthService {
  private baseUrl: string;
  private tokenKey = "odyssey_auth_token";
  private userKey = "odyssey_user_info";

  constructor(baseUrl?: string) {
    // Use centralized config with fallback
    this.baseUrl = baseUrl || config.backend.baseUrl;
  }

  // Store token securely
  private setToken(token: string): void {
    localStorage.setItem(this.tokenKey, token);
  }

  // Retrieve stored token
  getToken(): string | null {
    return localStorage.getItem(this.tokenKey);
  }

  // Remove token and user info
  private clearAuth(): void {
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.userKey);
  }

  // Store user info
  private setUserInfo(user: UserInfo): void {
    localStorage.setItem(this.userKey, JSON.stringify(user));
  }

  // Get stored user info
  getUserInfo(): UserInfo | null {
    const userJson = localStorage.getItem(this.userKey);
    return userJson ? JSON.parse(userJson) : null;
  }

  // Check if user is authenticated
  isAuthenticated(): boolean {
    return this.getToken() !== null;
  }

  // Helper function to handle error responses (both JSON and plain text)
  private async handleErrorResponse(response: Response, defaultMessage: string): Promise<string> {
    try {
      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        const error = await response.json();
        return error.detail || error.message || defaultMessage;
      } else {
        // Handle plain text responses (like rate limit messages)
        return await response.text();
      }
    } catch (parseError) {
      // Fallback if we can't parse the response
      return `Request failed with status ${response.status}`;
    }
  }

  // Register new user
  async register(credentials: RegisterCredentials): Promise<ApiResponse<LoginResponse>> {
    logger.request("POST", `${this.baseUrl}/api/auth/register`);

    const response = await fetch(`${this.baseUrl}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(credentials),
    });

    if (!response.ok) {
      const errorMessage = await this.handleErrorResponse(response, "Registration failed");
      logger.request("POST", `${this.baseUrl}/api/auth/register`, response.status, { error: errorMessage });
      throw new Error(errorMessage);
    }

    const registrationResponse: ApiResponse<LoginResponse> = await response.json();
    logger.request("POST", `${this.baseUrl}/api/auth/register`, response.status);

    // Store token and user info from the registration response
    if (registrationResponse.data?.access_token && registrationResponse.data?.user) {
      this.setToken(registrationResponse.data.access_token);
      this.setUserInfo(registrationResponse.data.user);
    }

    return registrationResponse;
  }

  // Login user
  async login(credentials: LoginCredentials): Promise<ApiResponse<LoginResponse>> {
    logger.request("POST", `${this.baseUrl}/api/auth/login`);

    const response = await fetch(`${this.baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(credentials),
    });

    if (!response.ok) {
      const errorMessage = await this.handleErrorResponse(response, "Login failed");
      logger.request("POST", `${this.baseUrl}/api/auth/login`, response.status, { error: errorMessage });
      throw new Error(errorMessage);
    }

    const loginResponse: ApiResponse<LoginResponse> = await response.json();
    logger.request("POST", `${this.baseUrl}/api/auth/login`, response.status);

    // Store token and user info
    if (loginResponse.data?.access_token && loginResponse.data?.user) {
      this.setToken(loginResponse.data.access_token);
      this.setUserInfo(loginResponse.data.user);
    }

    return loginResponse;
  }

  // Logout user (JWT stateless operation)
  async logout(): Promise<void> {
    const token = this.getToken();
    if (!token) return;

    try {
      const response = await fetch(`${this.baseUrl}/api/auth/logout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        logger.request("POST", `${this.baseUrl}/api/auth/logout`, response.status);
        try {
          const contentType = response.headers.get("content-type");
          if (contentType && contentType.includes("application/json")) {
            const result = await response.json();
            logger.debug("Logout successful", { message: result.message });
          } else {
            const result = await response.text();
            logger.debug("Logout successful", { result });
          }
        } catch (parseError) {
          logger.debug("Logout successful");
        }
      } else {
        const errorMessage = await this.handleErrorResponse(response, "Logout failed");
        logger.request("POST", `${this.baseUrl}/api/auth/logout`, response.status, { error: errorMessage });
        logger.warning("Logout request failed", { error: errorMessage });
      }
    } catch (error) {
      logger.warning("Logout request failed", { error: error instanceof Error ? error.message : error });
    } finally {
      // Always clear local auth data (JWT tokens are stateless)
      this.clearAuth();
    }
  }

  // Get current user info from server
  async getCurrentUser(): Promise<UserInfo> {
    const token = this.getToken();
    if (!token) {
      throw new Error("No authentication token");
    }

    logger.request("GET", `${this.baseUrl}/api/auth/me`);
    const response = await fetch(`${this.baseUrl}/api/auth/me`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      logger.request("GET", `${this.baseUrl}/api/auth/me`, response.status);
      if (response.status === 401) {
        // Token expired or invalid
        this.clearAuth();
        throw new Error("Authentication expired");
      }
      const errorMessage = await this.handleErrorResponse(response, "Failed to get user info");
      throw new Error(errorMessage);
    }

    const apiResponse = await response.json();
    logger.request("GET", `${this.baseUrl}/api/auth/me`, response.status);
    const user = apiResponse.data || apiResponse;
    this.setUserInfo(user);
    return user;
  }

  // Make authenticated API request
  async authenticatedFetch(url: string, options: RequestInit = {}): Promise<Response> {
    const token = this.getToken();
    if (!token) {
      throw new Error("No authentication token");
    }

    const headers = {
      ...options.headers,
      Authorization: `Bearer ${token}`,
    };

    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (response.status === 401) {
      // Token expired or invalid
      this.clearAuth();
      throw new Error("Authentication expired");
    }

    // Note: This method returns the Response object for the caller to handle
    // The caller can use handleErrorResponse() if needed for error parsing
    return response;
  }

  // Make authenticated API request to remote servers (does NOT clear auth on 401)
  async remoteServerFetch(url: string, options: RequestInit = {}): Promise<Response> {
    const token = this.getToken();
    if (!token) {
      throw new Error("No authentication token");
    }

    const headers = {
      ...options.headers,
      Authorization: `Bearer ${token}`,
    };

    const response = await fetch(url, {
      ...options,
      headers,
    });

    // Note: Do NOT clear auth on 401 - this is for remote server calls
    // where 401 means the remote server doesn't recognize our public key,
    // not that our Manager JWT token is expired
    return response;
  }

  // Admin Management Methods

  // Get all users (Admin only)
  async getUsers(): Promise<UserInfo[]> {
    const response = await this.authenticatedFetch(`${this.baseUrl}/api/auth/users`);

    if (!response.ok) {
      const errorMessage = await this.handleErrorResponse(response, "Failed to fetch users");
      throw new Error(errorMessage);
    }

    const apiResponse = await response.json();
    return apiResponse.data || [];
  }

  // Create new user (Admin only)
  async createUser(userData: CreateUserRequest): Promise<AdminApiResponse> {
    const response = await this.authenticatedFetch(`${this.baseUrl}/api/auth/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(userData),
    });

    if (!response.ok) {
      const errorMessage = await this.handleErrorResponse(response, "Failed to create user");
      throw new Error(errorMessage);
    }

    return response.json();
  }

  // Update user group (Admin only)
  async updateUserGroup(username: string, userGroup: UserGroup): Promise<AdminApiResponse> {
    const response = await this.authenticatedFetch(`${this.baseUrl}/api/auth/users/${username}/group`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ user_group: userGroup }),
    });

    if (!response.ok) {
      const errorMessage = await this.handleErrorResponse(response, "Failed to update user group");
      throw new Error(errorMessage);
    }

    return response.json();
  }

  // Delete user (Admin only)
  async deleteUser(username: string): Promise<AdminApiResponse> {
    const response = await this.authenticatedFetch(`${this.baseUrl}/api/auth/users/${username}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      const errorMessage = await this.handleErrorResponse(response, "Failed to delete user");
      throw new Error(errorMessage);
    }

    return response.json();
  }

  // Reset user password (Admin only)
  async resetUserPassword(username: string, password: string): Promise<AdminApiResponse> {
    const response = await this.authenticatedFetch(`${this.baseUrl}/api/auth/users/${username}/password`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ password }),
    });

    if (!response.ok) {
      const errorMessage = await this.handleErrorResponse(response, "Failed to reset password");
      throw new Error(errorMessage);
    }

    return response.json();
  }

  // Get the current manager's public key
  async getPublicKey(): Promise<string> {
    const response = await this.authenticatedFetch(`${this.baseUrl}/api/auth/public-key`);

    if (!response.ok) {
      const errorMessage = await this.handleErrorResponse(response, "Failed to get public key");
      throw new Error(errorMessage);
    }

    const result = await response.json();
    return result.data.publicKey;
  }

  // Get the current manager's issuer id for JWT tokens
  async getIssuerId(): Promise<string> {
    const response = await this.authenticatedFetch(`${this.baseUrl}/api/auth/issuer-id`);

    if (!response.ok) {
      const errorMessage = await this.handleErrorResponse(response, "Failed to get issuer id");
      throw new Error(errorMessage);
    }

    const result = await response.json();
    return result.data.issuerId;
  }

  // Refresh JWT token - generates a new JWT signed with the current private key
  // This is called after bootstrap to ensure the JWT matches the registered public key
  async refreshToken(): Promise<ApiResponse<LoginResponse>> {
    logger.request("POST", `${this.baseUrl}/api/auth/refresh-token`);

    const response = await this.authenticatedFetch(`${this.baseUrl}/api/auth/refresh-token`, {
      method: "POST",
    });

    if (!response.ok) {
      const errorMessage = await this.handleErrorResponse(response, "Failed to refresh token");
      logger.request("POST", `${this.baseUrl}/api/auth/refresh-token`, response.status, { error: errorMessage });
      throw new Error(errorMessage);
    }

    const refreshResponse: ApiResponse<LoginResponse> = await response.json();
    logger.request("POST", `${this.baseUrl}/api/auth/refresh-token`, response.status);

    // Store the new token and user info
    if (refreshResponse.data?.access_token && refreshResponse.data?.user) {
      this.setToken(refreshResponse.data.access_token);
      this.setUserInfo(refreshResponse.data.user);
      logger.debug("Token refreshed successfully - new JWT stored");
    }

    return refreshResponse;
  }
}
