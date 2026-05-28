import React, { useState } from "react";
import { FiChevronDown, FiActivity, FiFileText, FiSettings, FiTerminal, FiList, FiLoader } from "react-icons/fi";
import type { Server } from "../../types";
import { authActions } from "../../stores/auth";
import logger from "../../lib/logger";

interface ServerDropdownProps {
  server: Server;
  serverId: string;
  status: "healthy" | "unhealthy" | "unreachable" | "unknown";
  isActivated: boolean;
  lastHealthCheck: string | null;
  error?: string;
  isLoading?: boolean;
}

const ServerDropdown: React.FC<ServerDropdownProps> = ({
  server,
  serverId,
  status,
  isActivated,
  lastHealthCheck,
  error,
  isLoading = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const authService = authActions.getAuthService();

  const getStatusColor = () => {
    if (!isActivated) return "bg-gray-500"; // Gray: Mission not activated
    switch (status) {
      case "healthy":
        return "bg-green-500"; // Green: Mission activated AND healthy
      case "unhealthy":
        return "bg-yellow-500"; // Yellow: Mission activated but unhealthy/stale
      case "unreachable":
        return "bg-red-500"; // Red: Mission activation failed or server unreachable
      default:
        return "bg-gray-500"; // Gray: Unknown status
    }
  };

  const getStatusText = () => {
    if (!isActivated) return "Inactive";
    switch (status) {
      case "healthy":
        return "Active & Healthy";
      case "unhealthy":
        return "Active but Unhealthy";
      case "unreachable":
        return "Unreachable";
      default:
        return "Unknown";
    }
  };

  const handleTailSensorStream = () => {
    // Navigate to sensor tail tool with server pre-selected
    const url = `/tools/tail-sensors?server=${encodeURIComponent(server.url)}&port=${server.port}`;
    window.open(url, "_blank");
  };

  const handleLogs = () => {
    // Future implementation - placeholder
    logger.info("Logs action clicked", { serverId });
    alert("Logs feature coming soon!");
  };

  const handleConfiguration = () => {
    // Future implementation - placeholder
    logger.info("Configuration action clicked", { serverId });
    alert("Configuration feature coming soon!");
  };

  const handleTasks = () => {
    // Future implementation - placeholder
    logger.info("Tasks action clicked", { serverId });
    alert("Tasks feature coming soon!");
  };

  const handleTerminal = () => {
    // Future implementation - placeholder
    logger.info("Terminal action clicked", { serverId });
    alert("Terminal feature coming soon!");
  };

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm bg-white dark:bg-gray-700 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
      >
        {isLoading ? (
          <FiLoader className="animate-spin -ml-1 mr-2 h-4 w-4" />
        ) : (
          <div className={`w-2 h-2 rounded-full mr-2 ${getStatusColor()}`}></div>
        )}
        <span className="mr-2">{server.name || `${server.url}:${server.port}`}</span>
        <FiChevronDown className={`w-4 h-4 transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-56 rounded-md shadow-lg bg-white dark:bg-gray-800 ring-1 ring-black ring-opacity-5 z-10">
          <div className="py-1">
            {/* Server Status Info */}
            <div className="px-4 py-2 border-b border-gray-200 dark:border-gray-700">
              <div className="text-xs font-medium text-gray-900 dark:text-white mb-1">
                {server.url}:{server.port}
              </div>
              <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">Status: {getStatusText()}</div>
              {lastHealthCheck && (
                <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">
                  Last check: {new Date(lastHealthCheck).toLocaleTimeString()}
                </div>
              )}
              {error && <div className="text-xs text-red-600 dark:text-red-400">Error: {error}</div>}
            </div>

            {/* Action Items */}
            <button
              onClick={handleTailSensorStream}
              className="flex items-center w-full px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              <FiActivity className="mr-3 h-4 w-4" />
              Tail Sensor Stream
            </button>

            <button
              onClick={handleLogs}
              className="flex items-center w-full px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              <FiFileText className="mr-3 h-4 w-4" />
              Logs
            </button>

            <button
              onClick={handleTerminal}
              className="flex items-center w-full px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              <FiTerminal className="mr-3 h-4 w-4" />
              Terminal
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ServerDropdown;
