import type { AuthService } from "./auth-service";
import type { ManagerConfig, PublisherConfig, BootstrapRequest, ServerConnection, ApiResponse } from "../types";
import logger from "./logger";

export class ServerAdminClient {
  private baseUrl: string;
  private port: number;
  private authService: AuthService;

  constructor(serverConnection: ServerConnection, authService: AuthService) {
    this.baseUrl = serverConnection.baseUrl.replace(/\/$/, "");
    this.port = serverConnection.port;
    this.authService = authService;
  }

  private get apiUrl(): string {
    return `${this.baseUrl}:${this.port}`;
  }

  // Helper function to handle error responses (similar to auth service)
  private async handleErrorResponse(response: Response, defaultMessage: string): Promise<string> {
    try {
      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        const error = await response.json();
        return error.detail || error.message || error.error || defaultMessage;
      } else {
        // Handle plain text responses
        return await response.text();
      }
    } catch (parseError) {
      // Fallback if we can't parse the response
      return `Request failed with status ${response.status}: ${response.statusText}`;
    }
  }

  // Bootstrap Operations
  async checkBootstrapStatus(): Promise<{ isActive: boolean; timeRemaining?: number }> {
    try {
      const url = `${this.apiUrl}/admin/bootstrap/status`;
      logger.request("GET", url);

      const response = await fetch(url, { method: "GET" });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response, "Failed to check bootstrap status");
        logger.request("GET", url, response.status, { error: errorMessage });
        throw new Error(errorMessage);
      }

      const result = await response.json();
      logger.request("GET", url, response.status);
      return result.data || result;
    } catch (error) {
      logger.error("Failed to check bootstrap status", { error });
      throw error;
    }
  }

  async bootstrapServer(bootstrapToken: string, managerData: ManagerConfig): Promise<void> {
    try {
      const url = `${this.apiUrl}/admin/bootstrap/register-manager`;
      logger.request("POST", url);

      const requestBody = {
        manager: {
          id: managerData.id,
          name: managerData.name,
          description: managerData.description,
          publicKey: managerData.publicKey,
        },
      };

      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bootstrap ${bootstrapToken}`,
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response, "Bootstrap failed");
        logger.request("POST", url, response.status, { error: errorMessage });
        throw new Error(errorMessage);
      }

      logger.request("POST", url, response.status);
    } catch (error) {
      logger.error("Failed to bootstrap server", { error });
      throw error;
    }
  }

  // Manager Operations
  async getManagers(): Promise<ManagerConfig[]> {
    try {
      const url = `${this.apiUrl}/admin/managers`;
      logger.request("GET", url);

      const response = await this.authService.remoteServerFetch(url, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response, "Failed to fetch managers");
        logger.request("GET", url, response.status, { error: errorMessage });
        throw new Error(errorMessage);
      }

      const data = await response.json();
      logger.request("GET", url, response.status);
      return data.data || [];
    } catch (error) {
      logger.error("Failed to fetch managers", { error });
      throw error;
    }
  }

  async getManager(managerId: string): Promise<ManagerConfig> {
    try {
      const url = `${this.apiUrl}/admin/managers/${managerId}`;
      logger.request("GET", url);

      const response = await this.authService.remoteServerFetch(url, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response, "Failed to fetch manager");
        logger.request("GET", url, response.status, { error: errorMessage });
        throw new Error(errorMessage);
      }

      const data = await response.json();
      logger.request("GET", url, response.status);
      return data.data;
    } catch (error) {
      logger.error("Failed to fetch manager", { error, managerId });
      throw error;
    }
  }

  async createManager(manager: Omit<ManagerConfig, "id">): Promise<ManagerConfig> {
    try {
      const url = `${this.apiUrl}/admin/managers`;
      logger.request("POST", url);

      const response = await this.authService.remoteServerFetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(manager),
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response, "Failed to create manager");
        logger.request("POST", url, response.status, { error: errorMessage });
        throw new Error(errorMessage);
      }

      const data = await response.json();
      logger.request("POST", url, response.status);
      return data.data;
    } catch (error) {
      logger.error("Failed to create manager", { error, manager });
      throw error;
    }
  }

  async updateManager(managerId: string, manager: Partial<ManagerConfig>): Promise<ManagerConfig> {
    try {
      const url = `${this.apiUrl}/admin/managers/${managerId}`;
      logger.request("PUT", url);

      const response = await this.authService.remoteServerFetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(manager),
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response, "Failed to update manager");
        logger.request("PUT", url, response.status, { error: errorMessage });
        throw new Error(errorMessage);
      }

      const data = await response.json();
      logger.request("PUT", url, response.status);
      return data.data;
    } catch (error) {
      logger.error("Failed to update manager", { error, managerId, manager });
      throw error;
    }
  }

  async deleteManager(managerId: string): Promise<void> {
    try {
      const url = `${this.apiUrl}/admin/managers/${managerId}`;
      logger.request("DELETE", url);

      const response = await this.authService.remoteServerFetch(url, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response, "Failed to delete manager");
        logger.request("DELETE", url, response.status, { error: errorMessage });
        throw new Error(errorMessage);
      }

      logger.request("DELETE", url, response.status);
    } catch (error) {
      logger.error("Failed to delete manager", { error, managerId });
      throw error;
    }
  }

  // Publisher Operations
  async getPublishers(): Promise<PublisherConfig[]> {
    try {
      const url = `${this.apiUrl}/admin/publishers`;
      logger.request("GET", url);

      const response = await this.authService.remoteServerFetch(url, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response, "Failed to fetch publishers");
        logger.request("GET", url, response.status, { error: errorMessage });
        throw new Error(errorMessage);
      }

      const data = await response.json();
      logger.request("GET", url, response.status);
      return data.data || [];
    } catch (error) {
      logger.error("Failed to fetch publishers", { error });
      throw error;
    }
  }

  async getPublisher(publisherId: string): Promise<PublisherConfig> {
    try {
      const url = `${this.apiUrl}/admin/publishers/${publisherId}`;
      logger.request("GET", url);

      const response = await this.authService.remoteServerFetch(url, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response, "Failed to fetch publisher");
        logger.request("GET", url, response.status, { error: errorMessage });
        throw new Error(errorMessage);
      }

      const data = await response.json();
      logger.request("GET", url, response.status);
      return data.data;
    } catch (error) {
      logger.error("Failed to fetch publisher", { error, publisherId });
      throw error;
    }
  }

  async createPublisher(publisher: Omit<PublisherConfig, "id">): Promise<PublisherConfig> {
    try {
      const url = `${this.apiUrl}/admin/publishers`;
      logger.request("POST", url);

      const response = await this.authService.remoteServerFetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(publisher),
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response, "Failed to create publisher");
        logger.request("POST", url, response.status, { error: errorMessage });
        throw new Error(errorMessage);
      }

      const data = await response.json();
      logger.request("POST", url, response.status);
      return data.data;
    } catch (error) {
      logger.error("Failed to create publisher", { error, publisher });
      throw error;
    }
  }

  async updatePublisher(publisherId: string, publisher: Partial<PublisherConfig>): Promise<PublisherConfig> {
    try {
      const url = `${this.apiUrl}/admin/publishers/${publisherId}`;
      logger.request("PUT", url);

      const response = await this.authService.remoteServerFetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(publisher),
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response, "Failed to update publisher");
        logger.request("PUT", url, response.status, { error: errorMessage });
        throw new Error(errorMessage);
      }

      const data = await response.json();
      logger.request("PUT", url, response.status);
      return data.data;
    } catch (error) {
      logger.error("Failed to update publisher", { error, publisherId, publisher });
      throw error;
    }
  }

  async deletePublisher(publisherId: string): Promise<void> {
    try {
      const url = `${this.apiUrl}/admin/publishers/${publisherId}`;
      logger.request("DELETE", url);

      const response = await this.authService.remoteServerFetch(url, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response, "Failed to delete publisher");
        logger.request("DELETE", url, response.status, { error: errorMessage });
        throw new Error(errorMessage);
      }

      logger.request("DELETE", url, response.status);
    } catch (error) {
      logger.error("Failed to delete publisher", { error, publisherId });
      throw error;
    }
  }

  // Redis Operations
  async clearAuthCache(): Promise<void> {
    try {
      const url = `${this.apiUrl}/devtools/redis/clear-auth-cache`;
      logger.request("POST", url);

      const response = await this.authService.remoteServerFetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response, "Failed to clear auth cache");
        logger.request("POST", url, response.status, { error: errorMessage });
        throw new Error(errorMessage);
      }

      logger.request("POST", url, response.status);
    } catch (error) {
      logger.error("Failed to clear auth cache", { error });
      throw error;
    }
  }

  // Server Information Operations
  async getServerInfo(): Promise<any> {
    try {
      const url = `${this.apiUrl}/devtools/info`;
      logger.request("GET", url);

      const response = await this.authService.remoteServerFetch(url, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response, "Failed to fetch server information");
        logger.request("GET", url, response.status, { error: errorMessage });
        throw new Error(errorMessage);
      }

      const data = await response.json();
      logger.request("GET", url, response.status);
      return data.data || data;
    } catch (error) {
      logger.error("Failed to fetch server information", { error });
      throw error;
    }
  }

  async getQueueStatus(): Promise<any> {
    try {
      const url = `${this.apiUrl}/devtools/redis/queue-status`;
      logger.request("GET", url);

      const response = await this.authService.remoteServerFetch(url, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response, "Failed to fetch queue status");
        logger.request("GET", url, response.status, { error: errorMessage });
        throw new Error(errorMessage);
      }

      const data = await response.json();
      logger.request("GET", url, response.status);
      return data.data || data;
    } catch (error) {
      logger.error("Failed to fetch queue status", { error });
      throw error;
    }
  }

  async getRedisKeys(): Promise<any> {
    try {
      const url = `${this.apiUrl}/devtools/redis/keys`;
      logger.request("GET", url);

      const response = await this.authService.remoteServerFetch(url, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response, "Failed to fetch Redis keys");
        logger.request("GET", url, response.status, { error: errorMessage });
        throw new Error(errorMessage);
      }

      const data = await response.json();
      logger.request("GET", url, response.status);
      return data.data || data;
    } catch (error) {
      logger.error("Failed to fetch Redis keys", { error });
      throw error;
    }
  }

  async getRedisDump(): Promise<any> {
    try {
      const url = `${this.apiUrl}/devtools/redis/dump`;
      logger.request("GET", url);

      const response = await this.authService.remoteServerFetch(url, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response, "Failed to fetch Redis dump");
        logger.request("GET", url, response.status, { error: errorMessage });
        throw new Error(errorMessage);
      }

      const data = await response.json();
      logger.request("GET", url, response.status);
      return data.data || data;
    } catch (error) {
      logger.error("Failed to fetch Redis dump", { error });
      throw error;
    }
  }

  // Health check operation
  async testConnection(): Promise<boolean> {
    try {
      const url = `${this.apiUrl}/health`;
      logger.request("GET", url);

      // Create a timeout promise
      const timeoutPromise = new Promise<Response>((_, reject) => {
        setTimeout(() => reject(new Error("Connection timeout")), 5000);
      });

      const fetchPromise = fetch(url, {
        method: "GET",
      });

      const response = await Promise.race([fetchPromise, timeoutPromise]);
      const isHealthy = response.ok;
      logger.request("GET", url, response.status);
      return isHealthy;
    } catch (error) {
      logger.error("Connection test failed", { error, apiUrl: this.apiUrl });
      return false;
    }
  }
}
