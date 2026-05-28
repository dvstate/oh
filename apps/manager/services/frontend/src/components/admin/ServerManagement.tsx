import React, { useState, useEffect } from "react";
import { useStore } from "@nanostores/react";
import { FiServer } from "react-icons/fi";
import { serverAdminState, setServers, setActiveServer, setLoading, setError } from "../../stores/server-admin";
import { authActions } from "../../stores/auth";
import ServerDropdown from "./server-management/ServerDropdown";
import ServerConfiguration from "./server-management/ServerConfiguration";
import AddServerModal from "./server-management/AddServerModal";
import type { ServerConnection } from "../../types";

const ServerManagement: React.FC = () => {
  const { servers, activeServerId, isLoading, error } = useStore(serverAdminState);
  const [showAddServerModal, setShowAddServerModal] = useState(false);

  useEffect(() => {
    loadServers();
  }, []);

  const loadServers = async () => {
    setLoading(true);
    try {
      // Load servers from localStorage or API
      const savedServers = localStorage.getItem("odyssey-servers");
      if (savedServers) {
        setServers(JSON.parse(savedServers));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load servers");
    } finally {
      setLoading(false);
    }
  };

  const handleAddServer = () => {
    setShowAddServerModal(true);
  };

  const handleServerAdded = (server: ServerConnection) => {
    const updatedServers = [...servers, server];
    setServers(updatedServers);
    localStorage.setItem("odyssey-servers", JSON.stringify(updatedServers));
    setShowAddServerModal(false);
    setActiveServer(server.id);
  };

  const handleServerSelect = (serverId: string) => {
    setActiveServer(serverId);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Server Management</h2>
        <p className="mt-1 text-gray-600 dark:text-gray-400">
          Manage remote Odyssey Server instances and their configurations
        </p>
      </div>

      {/* Error Display */}
      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
          <div className="flex">
            <div className="ml-3">
              <h3 className="text-sm font-medium text-red-800 dark:text-red-200">Error</h3>
              <div className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</div>
            </div>
          </div>
        </div>
      )}

      {/* Server Dropdown */}
      <ServerDropdown
        servers={servers}
        activeServerId={activeServerId}
        onServerSelect={handleServerSelect}
        onAddServer={handleAddServer}
      />

      {/* Server Configuration */}
      {activeServerId ? (
        <ServerConfiguration serverId={activeServerId} />
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-8 text-center">
          <FiServer className="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">No Server Selected</h3>
          <p className="text-gray-600 dark:text-gray-400">
            Select a server from the dropdown above to view and manage its configuration
          </p>
        </div>
      )}

      {/* Add Server Modal */}
      {showAddServerModal && (
        <AddServerModal onClose={() => setShowAddServerModal(false)} onServerAdded={handleServerAdded} />
      )}
    </div>
  );
};

export default ServerManagement;
