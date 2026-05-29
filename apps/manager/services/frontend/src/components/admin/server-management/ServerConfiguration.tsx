import React, { useState, useEffect } from "react";
import { useStore } from "@nanostores/react";
import { FiCheck, FiAlertCircle, FiKey } from "react-icons/fi";
import { serverAdminState, setServerManagers, setServerPublishers } from "../../../stores/server-admin";
import { authActions } from "../../../stores/auth";
import { ServerAdminClient } from "../../../lib/server-admin-client";
import type { ManagerConfig, PublisherConfig, ServerConnection, BootstrapRequest } from "../../../types";
import VerticalSubsectionMenu from "./VerticalSubsectionMenu";
import ManagerCardList from "./ManagerCardList";
import PublisherCardList from "./PublisherCardList";
import RedisToolsPanel from "./RedisToolsPanel";
import ServerInfoPanel from "./ServerInfoPanel";
import SensorQueuePanel from "./SensorQueuePanel";
import RedisKeysPanel from "./RedisKeysPanel";
import RedisDumpPanel from "./RedisDumpPanel";
import ManagerModal from "./ManagerModal";
import PublisherModal from "./PublisherModal";

interface ServerConfigurationProps {
  serverId: string;
}

const ServerConfiguration: React.FC<ServerConfigurationProps> = ({ serverId }) => {
  const { servers, managers, publishers } = useStore(serverAdminState);
  const [activeSubsection, setActiveSubsection] = useState<
    "managers" | "publishers" | "redis" | "server-info" | "sensor-queue" | "redis-keys" | "redis-dump"
  >("managers");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isUnauthorized, setIsUnauthorized] = useState(false);
  const [showBootstrapForm, setShowBootstrapForm] = useState(false);

  // Bootstrap form state
  const [bootstrapToken, setBootstrapToken] = useState("");
  const [isBootstrapping, setIsBootstrapping] = useState(false);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [bootstrapSuccess, setBootstrapSuccess] = useState(false);

  // Modal states
  const [showManagerModal, setShowManagerModal] = useState(false);
  const [showPublisherModal, setShowPublisherModal] = useState(false);
  const [editingManager, setEditingManager] = useState<ManagerConfig | null>(null);
  const [editingPublisher, setEditingPublisher] = useState<PublisherConfig | null>(null);

  const server = servers.find((s) => s.id === serverId);
  const serverManagers = managers[serverId] || [];
  const serverPublishers = publishers[serverId] || [];

  useEffect(() => {
    if (server) {
      loadServerConfiguration();
    }
  }, [serverId, server]);

  const loadServerConfiguration = async () => {
    if (!server) return;

    setIsLoading(true);
    setError(null);
    setIsUnauthorized(false);
    setShowBootstrapForm(false);
    setBootstrapSuccess(false);

    try {
      const authService = authActions.getAuthService();
      const client = new ServerAdminClient(server, authService);

      const [managersData, publishersData] = await Promise.all([client.getManagers(), client.getPublishers()]);

      setServerManagers(serverId, managersData);
      setServerPublishers(serverId, publishersData);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Failed to load server configuration";

      // Provide more helpful error messages for common scenarios
      if (errorMessage.includes("401") || errorMessage.includes("Unauthorized")) {
        setIsUnauthorized(true);
        setShowBootstrapForm(true);
        setError(
          `Server authorization failed: The remote server does not recognize this Manager's public key. ` +
            `This is expected for newly added servers that haven't been configured yet. ` +
            `You may need to bootstrap the server or add this Manager's public key to the server's configuration.`,
        );
      } else if (errorMessage.includes("Connection timeout") || errorMessage.includes("Failed to fetch")) {
        setError(
          `Unable to connect to server at ${server.baseUrl}:${server.port}. Please check the server address and ensure it's running.`,
        );
      } else {
        setError(errorMessage);
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Manager handlers
  const handleAddManager = () => {
    setEditingManager(null);
    setShowManagerModal(true);
  };

  const handleEditManager = (manager: ManagerConfig) => {
    setEditingManager(manager);
    setShowManagerModal(true);
  };

  const handleSaveManager = async (manager: ManagerConfig) => {
    if (!server) throw new Error("Server not found");

    const authService = authActions.getAuthService();
    const client = new ServerAdminClient(server, authService);

    if (editingManager) {
      // Update existing manager
      await client.updateManager(manager.id, manager);
      const updatedManagers = serverManagers.map((m) => (m.id === manager.id ? manager : m));
      setServerManagers(serverId, updatedManagers);
    } else {
      // Add new manager
      const createdManager = await client.createManager(manager);
      const updatedManagers = [...serverManagers, createdManager];
      setServerManagers(serverId, updatedManagers);
    }
  };

  const handleDeleteManager = async (managerId: string) => {
    if (!server) return;

    try {
      const authService = authActions.getAuthService();
      const client = new ServerAdminClient(server, authService);
      await client.deleteManager(managerId);
      const updatedManagers = serverManagers.filter((m) => m.id !== managerId);
      setServerManagers(serverId, updatedManagers);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete manager");
    }
  };

  // Publisher handlers
  const handleAddPublisher = () => {
    setEditingPublisher(null);
    setShowPublisherModal(true);
  };

  const handleEditPublisher = (publisher: PublisherConfig) => {
    setEditingPublisher(publisher);
    setShowPublisherModal(true);
  };

  const handleSavePublisher = async (publisher: PublisherConfig) => {
    if (!server) throw new Error("Server not found");

    const authService = authActions.getAuthService();
    const client = new ServerAdminClient(server, authService);

    if (editingPublisher) {
      // Update existing publisher
      await client.updatePublisher(publisher.id, publisher);
      const updatedPublishers = serverPublishers.map((p) => (p.id === publisher.id ? publisher : p));
      setServerPublishers(serverId, updatedPublishers);
    } else {
      // Add new publisher
      const createdPublisher = await client.createPublisher(publisher);
      const updatedPublishers = [...serverPublishers, createdPublisher];
      setServerPublishers(serverId, updatedPublishers);
    }
  };

  const handleDeletePublisher = async (publisherId: string) => {
    if (!server) return;

    try {
      const authService = authActions.getAuthService();
      const client = new ServerAdminClient(server, authService);
      await client.deletePublisher(publisherId);
      const updatedPublishers = serverPublishers.filter((p) => p.id !== publisherId);
      setServerPublishers(serverId, updatedPublishers);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete publisher");
    }
  };

  // Redis handlers
  const handleClearAuthCache = async () => {
    if (!server) throw new Error("Server not found");

    const authService = authActions.getAuthService();
    const client = new ServerAdminClient(server, authService);
    await client.clearAuthCache();
  };

  // Info handlers
  const handleFetchServerInfo = async () => {
    if (!server) throw new Error("Server not found");

    const authService = authActions.getAuthService();
    const client = new ServerAdminClient(server, authService);
    return await client.getServerInfo();
  };

  // Sensor Queue handlers
  const handleFetchQueueStatus = async () => {
    if (!server) throw new Error("Server not found");

    const authService = authActions.getAuthService();
    const client = new ServerAdminClient(server, authService);
    return await client.getQueueStatus();
  };

  // Redis Keys handlers
  const handleFetchRedisKeys = async () => {
    if (!server) throw new Error("Server not found");

    const authService = authActions.getAuthService();
    const client = new ServerAdminClient(server, authService);
    return await client.getRedisKeys();
  };

  // Redis Dump handlers
  const handleFetchRedisDump = async () => {
    if (!server) throw new Error("Server not found");

    const authService = authActions.getAuthService();
    const client = new ServerAdminClient(server, authService);
    return await client.getRedisDump();
  };

  const handleBootstrap = async () => {
    if (!server || !bootstrapToken.trim()) return;

    setIsBootstrapping(true);
    setBootstrapError(null);

    try {
      const authService = authActions.getAuthService();
      const client = new ServerAdminClient(server, authService);

      // Get current user info to create manager config
      const userInfo = authService.getUserInfo();
      if (!userInfo) {
        throw new Error("User information not available");
      }

      const managerConfig: ManagerConfig = {
        id: await authService.getIssuerId(),
        name: "Manager",
        description: `Bootstrapped on ${new Date().toLocaleString()}`,
        publicKey: await authService.getPublicKey(),
      };

      await client.bootstrapServer(bootstrapToken, managerConfig);

      // IMPORTANT: Refresh the JWT token after bootstrap
      // This ensures the JWT is signed with the current private key
      // that corresponds to the public key we just registered
      await authService.refreshToken();

      setBootstrapSuccess(true);
      setShowBootstrapForm(false);
      setBootstrapToken("");

      // Reload server configuration after successful bootstrap
      setTimeout(() => {
        loadServerConfiguration();
      }, 1000);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Bootstrap failed";
      setBootstrapError(errorMessage);
    } finally {
      setIsBootstrapping(false);
    }
  };

  if (!server) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-8 text-center">
        <p className="text-gray-600 dark:text-gray-400">Server not found</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-8 text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
        <p className="mt-2 text-gray-600 dark:text-gray-400">Loading configuration...</p>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
      {/* Header */}
      <div className="p-4 border-b border-gray-200 dark:border-gray-700">
        <h3 className="text-lg font-medium text-gray-900 dark:text-white">Managing: {server.name}</h3>
      </div>

      {/* Error Display */}
      {error && (
        <div className="mx-6 mt-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3">
          <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
        </div>
      )}

      {/* Bootstrap Success Message */}
      {bootstrapSuccess && (
        <div className="mx-6 mt-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-3">
          <div className="flex items-center">
            <FiCheck className="w-4 h-4 text-green-600 dark:text-green-400 mr-2" />
            <p className="text-sm text-green-700 dark:text-green-300">
              Bootstrap successful! Server is now configured and ready to use.
            </p>
          </div>
        </div>
      )}

      {/* Bootstrap Form */}
      {showBootstrapForm && isUnauthorized && (
        <div className="mx-6 mt-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
          <div className="flex items-start">
            <FiKey className="w-5 h-5 text-blue-600 dark:text-blue-400 mr-3 mt-0.5 flex-shrink-0" />
            <div className="flex-1">
              <h4 className="text-sm font-medium text-blue-900 dark:text-blue-100 mb-2">Bootstrap Server</h4>
              <p className="text-sm text-blue-700 dark:text-blue-300 mb-4">
                Enter the server's bootstrap token to register this Manager and enable server configuration.
              </p>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="bootstrap-token"
                    className="block text-sm font-medium text-blue-900 dark:text-blue-100 mb-1"
                  >
                    Bootstrap Token
                  </label>
                  <input
                    id="bootstrap-token"
                    type="text"
                    value={bootstrapToken}
                    onChange={(e) => setBootstrapToken(e.target.value)}
                    placeholder="Enter bootstrap token..."
                    disabled={isBootstrapping}
                    className="block w-full px-3 py-2 border border-blue-300 dark:border-blue-600 rounded-md shadow-sm placeholder-blue-400 dark:placeholder-blue-500 focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-blue-900/50 dark:text-blue-100 text-sm"
                  />
                </div>

                {bootstrapError && (
                  <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-md p-2">
                    <div className="flex items-center">
                      <FiAlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 mr-2" />
                      <p className="text-sm text-red-700 dark:text-red-300">{bootstrapError}</p>
                    </div>
                  </div>
                )}

                <div className="flex items-center space-x-3">
                  <button
                    onClick={handleBootstrap}
                    disabled={isBootstrapping || !bootstrapToken.trim()}
                    className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isBootstrapping ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                        Bootstrapping...
                      </>
                    ) : (
                      <>
                        <FiKey className="w-4 h-4 mr-2" />
                        Bootstrap Server
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => {
                      setShowBootstrapForm(false);
                      setBootstrapToken("");
                      setBootstrapError(null);
                    }}
                    disabled={isBootstrapping}
                    className="inline-flex items-center px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content - Only show when server is properly configured */}
      {!isUnauthorized && !error && !isBootstrapping && (
        <div className="flex">
          {/* Vertical Subsection Menu */}
          <VerticalSubsectionMenu
            activeSubsection={activeSubsection}
            onSubsectionChange={setActiveSubsection}
            managerCount={serverManagers.length}
            publisherCount={serverPublishers.length}
          />

          {/* Configuration Area */}
          {activeSubsection === "managers" && (
            <ManagerCardList
              serverId={serverId}
              managers={serverManagers}
              onAdd={handleAddManager}
              onEdit={handleEditManager}
              onDelete={handleDeleteManager}
            />
          )}

          {activeSubsection === "publishers" && (
            <PublisherCardList
              serverId={serverId}
              publishers={serverPublishers}
              onAdd={handleAddPublisher}
              onEdit={handleEditPublisher}
              onDelete={handleDeletePublisher}
            />
          )}

          {activeSubsection === "redis" && (
            <RedisToolsPanel serverId={serverId} onClearAuthCache={handleClearAuthCache} />
          )}

          {activeSubsection === "server-info" && (
            <ServerInfoPanel serverId={serverId} onFetchServerInfo={handleFetchServerInfo} />
          )}

          {activeSubsection === "sensor-queue" && (
            <SensorQueuePanel serverId={serverId} onFetchQueueStatus={handleFetchQueueStatus} />
          )}

          {activeSubsection === "redis-keys" && (
            <RedisKeysPanel serverId={serverId} onFetchRedisKeys={handleFetchRedisKeys} />
          )}

          {activeSubsection === "redis-dump" && (
            <RedisDumpPanel serverId={serverId} onFetchRedisDump={handleFetchRedisDump} />
          )}
        </div>
      )}

      {/* Manager Modal */}
      <ManagerModal
        isOpen={showManagerModal}
        onClose={() => {
          setShowManagerModal(false);
          setEditingManager(null);
        }}
        onSave={handleSaveManager}
        initialData={editingManager}
        mode={editingManager ? "edit" : "add"}
      />

      {/* Publisher Modal */}
      <PublisherModal
        isOpen={showPublisherModal}
        onClose={() => {
          setShowPublisherModal(false);
          setEditingPublisher(null);
        }}
        onSave={handleSavePublisher}
        initialData={editingPublisher}
        mode={editingPublisher ? "edit" : "add"}
      />
    </div>
  );
};

export default ServerConfiguration;
