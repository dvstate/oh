import React, { useState } from "react";
import { FiServer, FiAlertTriangle } from "react-icons/fi";
import { Modal } from "../../ui";
import type { ServerConnection } from "../../../types";

interface AddServerModalProps {
  onClose: () => void;
  onServerAdded: (server: ServerConnection) => void;
}

const AddServerModal: React.FC<AddServerModalProps> = ({ onClose, onServerAdded }) => {
  const [serverInfo, setServerInfo] = useState({
    name: "",
    baseUrl: "",
    port: 8000,
    description: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      // Create the server connection object
      const newServer: ServerConnection = {
        id: `server-${Date.now()}`,
        name: serverInfo.name.trim(),
        baseUrl: serverInfo.baseUrl.trim(),
        port: serverInfo.port,
        description: serverInfo.description.trim(),
        status: "disconnected", // Default status - will be determined by configuration section
      };

      // Add the server to the list
      onServerAdded(newServer);

      // Close the modal
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add server");
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    if (!isLoading) {
      onClose();
    }
  };

  return (
    <Modal isOpen={true} onClose={handleClose} title="Add Odyssey Server" size="lg">
      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label htmlFor="serverName" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Server Name
          </label>
          <input
            type="text"
            id="serverName"
            value={serverInfo.name}
            onChange={(e) => setServerInfo({ ...serverInfo, name: e.target.value })}
            placeholder="Enter server name"
            disabled={isLoading}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white disabled:opacity-50 disabled:cursor-not-allowed"
            required
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="serverUrl" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Server URL/IP
            </label>
            <input
              type="text"
              id="serverUrl"
              value={serverInfo.baseUrl}
              onChange={(e) => setServerInfo({ ...serverInfo, baseUrl: e.target.value })}
              placeholder="https://server.example.com"
              disabled={isLoading}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white disabled:opacity-50 disabled:cursor-not-allowed"
              required
            />
          </div>

          <div>
            <label htmlFor="serverPort" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Port
            </label>
            <input
              type="number"
              id="serverPort"
              value={serverInfo.port}
              onChange={(e) => setServerInfo({ ...serverInfo, port: parseInt(e.target.value) || 8000 })}
              disabled={isLoading}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white disabled:opacity-50 disabled:cursor-not-allowed"
              required
              min="1"
              max="65535"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="serverDescription"
            className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2"
          >
            Description (Optional)
          </label>
          <textarea
            id="serverDescription"
            value={serverInfo.description}
            onChange={(e) => setServerInfo({ ...serverInfo, description: e.target.value })}
            placeholder="Enter server description"
            rows={3}
            disabled={isLoading}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white disabled:opacity-50 disabled:cursor-not-allowed"
          />
        </div>

        {/* Error Message */}
        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-md">
            <div className="flex">
              <FiAlertTriangle className="w-5 h-5 text-red-400 mr-2 flex-shrink-0" />
              <span className="text-sm text-red-700 dark:text-red-400">{error}</span>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex justify-end space-x-3">
          <button
            type="button"
            onClick={handleClose}
            disabled={isLoading}
            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md hover:bg-gray-50 dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isLoading || !serverInfo.name.trim() || !serverInfo.baseUrl.trim()}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <div className="flex items-center">
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                Adding...
              </div>
            ) : (
              "Add Server"
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default AddServerModal;
