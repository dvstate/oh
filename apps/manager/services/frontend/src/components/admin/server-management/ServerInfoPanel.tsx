import React, { useState, useEffect } from "react";
import { FiInfo, FiRefreshCw, FiServer } from "react-icons/fi";
import JSONViewer from "../../ui/JSONViewer";

interface ServerInfoPanelProps {
  serverId: string;
  onFetchServerInfo: () => Promise<any>;
}

const ServerInfoPanel: React.FC<ServerInfoPanelProps> = ({ serverId, onFetchServerInfo }) => {
  const [serverInfo, setServerInfo] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  const fetchData = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const data = await onFetchServerInfo();
      setServerInfo(data);
      setLastRefresh(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch server information");
      setServerInfo(null);
    } finally {
      setIsLoading(false);
    }
  };

  // Load data on component mount
  useEffect(() => {
    fetchData();
  }, [serverId]);

  const handleRefresh = () => {
    fetchData();
  };

  const formatLastRefresh = (date: Date) => {
    return date.toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  return (
    <div className="flex-1 p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center">
          <FiInfo className="w-5 h-5 text-blue-600 dark:text-blue-400 mr-3" />
          <div>
            <h4 className="text-lg font-medium text-gray-900 dark:text-white">Server Information</h4>
          </div>
        </div>
        <div className="flex items-center space-x-3">
          {lastRefresh && (
            <span className="text-xs text-gray-500 dark:text-gray-400">
              Last updated: {formatLastRefresh(lastRefresh)}
            </span>
          )}
          <button
            onClick={handleRefresh}
            disabled={isLoading}
            className="inline-flex items-center px-3 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200"
          >
            <FiRefreshCw className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
            {isLoading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && !serverInfo && (
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-8 text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-400">Loading server information...</p>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 mb-6">
          <div className="flex items-center">
            <FiServer className="w-5 h-5 text-red-600 dark:text-red-400 mr-3" />
            <div>
              <h5 className="text-sm font-medium text-red-800 dark:text-red-200">Failed to Load Server Information</h5>
              <p className="text-sm text-red-700 dark:text-red-300 mt-1">{error}</p>
            </div>
          </div>
          <div className="mt-4">
            <button
              onClick={handleRefresh}
              disabled={isLoading}
              className="inline-flex items-center px-3 py-2 border border-red-300 dark:border-red-600 text-sm font-medium rounded-md text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/40 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200"
            >
              <FiRefreshCw className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
              Try Again
            </button>
          </div>
        </div>
      )}

      {/* Server Information Display */}
      {serverInfo && !isLoading && (
        <div className="space-y-4">
          {/* JSON Viewer */}
          <JSONViewer
            data={serverInfo}
            collapseAll={false}
            showTypes={false}
            showCopy={false}
            showObjectLabel={false}
            alternateRowColors={true}
            maxDepth={10}
            className="shadow-sm"
          />
        </div>
      )}

      {/* Empty State */}
      {!serverInfo && !isLoading && !error && (
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-8 text-center">
          <FiServer className="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <p className="text-gray-500 dark:text-gray-400 mb-4">
            No server information available. Click refresh to load the latest data.
          </p>
          <button
            onClick={handleRefresh}
            className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md font-medium focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
          >
            <FiRefreshCw className="mr-2 h-4 w-4" />
            Load Server Information
          </button>
        </div>
      )}
    </div>
  );
};

export default ServerInfoPanel;
