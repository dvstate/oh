import React, { useState, useRef, useEffect } from "react";
import { FiServer, FiTrash2, FiAlertTriangle, FiChevronDown, FiPlus } from "react-icons/fi";
import { removeServer, clearAllServers } from "../../../stores/server-admin";
import type { ServerConnection } from "../../../types";

interface ServerDropdownProps {
  servers: ServerConnection[];
  activeServerId: string | null;
  onServerSelect: (serverId: string) => void;
  onAddServer: () => void;
}

const ServerDropdown: React.FC<ServerDropdownProps> = ({ servers, activeServerId, onServerSelect, onAddServer }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showRemoveConfirm, setShowRemoveConfirm] = useState<string | null>(null);
  const [showClearAllConfirm, setShowClearAllConfirm] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Get the currently selected server
  const activeServer = servers.find((server) => server.id === activeServerId);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleServerClick = (serverId: string) => {
    onServerSelect(serverId);
    setIsOpen(false);
  };

  const handleAddServerClick = () => {
    onAddServer();
    setIsOpen(false);
  };

  const handleRemoveServer = (serverId: string, serverName: string, event: React.MouseEvent) => {
    event.stopPropagation();
    setShowRemoveConfirm(serverId);
  };

  const confirmRemoveServer = (serverId: string) => {
    removeServer(serverId);
    setShowRemoveConfirm(null);
  };

  const handleClearAll = () => {
    setShowClearAllConfirm(true);
    setIsOpen(false);
  };

  const confirmClearAll = () => {
    clearAllServers();
    setShowClearAllConfirm(false);
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Dropdown Trigger Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between px-4 py-3 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
      >
        <div className="flex items-center space-x-3 min-w-0 flex-1">
          <FiServer className="w-5 h-5 text-gray-400 flex-shrink-0" />
          <div className="text-left min-w-0 flex-1">
            {activeServer ? (
              <>
                <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{activeServer.name}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                  {activeServer.baseUrl}:{activeServer.port}
                </p>
              </>
            ) : (
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {servers.length > 0 ? "Select a server..." : "No servers available"}
              </p>
            )}
          </div>
        </div>
        <FiChevronDown className={`w-5 h-5 text-gray-400 transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg z-50 max-h-96 overflow-hidden">
          {/* Add Server Button */}
          <div className="p-2 border-b border-gray-200 dark:border-gray-700">
            <button
              onClick={handleAddServerClick}
              className="w-full flex items-center space-x-2 px-3 py-2 text-sm font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-md transition-colors"
            >
              <FiPlus className="w-4 h-4" />
              <span>Add Server</span>
            </button>
          </div>

          {/* Server List */}
          <div className="max-h-64 overflow-y-auto">
            {servers.length === 0 ? (
              <div className="p-6 text-center">
                <FiServer className="w-8 h-8 text-gray-400 mx-auto mb-3" />
                <p className="text-sm text-gray-600 dark:text-gray-400">No recent servers</p>
              </div>
            ) : (
              servers.map((server) => (
                <div
                  key={server.id}
                  className={`flex items-center space-x-3 p-3 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors ${
                    activeServerId === server.id ? "bg-blue-50 dark:bg-blue-900/20" : ""
                  }`}
                >
                  <button onClick={() => handleServerClick(server.id)} className="flex-1 text-left min-w-0">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                        {server.name}
                        {activeServerId === server.id && (
                          <span className="ml-2 text-xs text-blue-600 dark:text-blue-400">(Selected)</span>
                        )}
                      </p>
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-400 truncate">
                      {server.baseUrl}:{server.port}
                    </p>
                    {server.description && (
                      <p className="text-xs text-gray-500 dark:text-gray-500 mt-1 truncate">{server.description}</p>
                    )}
                  </button>
                  <button
                    onClick={(e) => handleRemoveServer(server.id, server.name, e)}
                    className="flex-shrink-0 p-1 text-gray-400 hover:text-red-500 dark:text-gray-500 dark:hover:text-red-400 transition-colors"
                    title="Remove server"
                  >
                    <FiTrash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Clear All Button */}
          {servers.length > 0 && (
            <div className="p-2 border-t border-gray-200 dark:border-gray-700">
              <button
                onClick={handleClearAll}
                className="w-full text-sm text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-900/20 px-3 py-2 rounded-md transition-colors"
              >
                Clear All Servers
              </button>
            </div>
          )}
        </div>
      )}

      {/* Remove Server Confirmation Modal */}
      {showRemoveConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 max-w-md w-full mx-4">
            <div className="flex items-center mb-4">
              <FiAlertTriangle className="w-6 h-6 text-red-500 mr-3" />
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">Remove Server</h3>
            </div>
            <p className="text-gray-600 dark:text-gray-400 mb-6">
              Are you sure you want to remove this server from your recent list? This action cannot be undone.
            </p>
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => setShowRemoveConfirm(null)}
                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-md transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => confirmRemoveServer(showRemoveConfirm)}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Confirmation Modal */}
      {showClearAllConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 max-w-md w-full mx-4">
            <div className="flex items-center mb-4">
              <FiAlertTriangle className="w-6 h-6 text-red-500 mr-3" />
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">Clear All Servers</h3>
            </div>
            <p className="text-gray-600 dark:text-gray-400 mb-6">
              Are you sure you want to clear all servers from your recent list? This action cannot be undone.
            </p>
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => setShowClearAllConfirm(false)}
                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-md transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmClearAll}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors"
              >
                Clear All
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ServerDropdown;
