import React, { useState, useEffect } from "react";
import { FiCopy, FiCheck, FiAlertCircle, FiLoader, FiShield } from "react-icons/fi";
import { AuthService } from "../../lib/auth-service";
import { config } from "../../config";

interface ManagerConfig {
  id: string;
  name: string;
  description: string;
  publicKey: string;
  createdAt: string;
  updatedAt: string;
}

const SecuritySection: React.FC = () => {
  const [managerConfig, setManagerConfig] = useState<ManagerConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Initialize AuthService with backend URL
  const authService = new AuthService(config.backend.baseUrl);

  useEffect(() => {
    fetchManagerConfig();
  }, []);

  const fetchManagerConfig = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await authService.authenticatedFetch(`${config.backend.baseUrl}/api/auth/manager-config`, {
        method: "GET",
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch manager configuration: ${response.status}`);
      }

      const responseData = await response.json();
      setManagerConfig(responseData.data);
    } catch (err) {
      console.error("Failed to fetch manager config:", err);
      setError(err instanceof Error ? err.message : "Failed to fetch manager configuration");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!managerConfig) return;

    try {
      const jsonString = JSON.stringify(managerConfig, null, 2);
      await navigator.clipboard.writeText(jsonString);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy to clipboard:", err);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="flex items-center space-x-3 text-gray-500 dark:text-gray-400">
          <FiLoader className="w-5 h-5 animate-spin" />
          <span>Loading manager configuration...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-6">
        <div className="flex items-start space-x-3">
          <FiAlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 mt-0.5 flex-shrink-0" />
          <div>
            <h3 className="text-sm font-medium text-red-800 dark:text-red-200">Failed to Load Configuration</h3>
            <p className="mt-1 text-sm text-red-700 dark:text-red-300">{error}</p>
            <button
              onClick={fetchManagerConfig}
              className="mt-3 text-sm text-red-600 dark:text-red-400 hover:text-red-500 dark:hover:text-red-300 underline"
            >
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!managerConfig) {
    return (
      <div className="text-center py-12">
        <FiShield className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">No Configuration Available</h3>
        <p className="text-gray-500 dark:text-gray-400">Manager configuration could not be loaded.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Security Configuration</h2>
        <p className="text-gray-600 dark:text-gray-400">
          Manager configuration for server integration. Copy this configuration to your server's managers file.
        </p>
      </div>

      {/* Instructions */}
      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
        <div className="flex items-start space-x-3">
          <FiShield className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
          <div className="text-sm">
            <h4 className="font-medium text-blue-800 dark:text-blue-200 mb-1">Integration Instructions</h4>
            <p className="text-blue-700 dark:text-blue-300 mb-2">
              Copy the configuration below and paste it into your server's managers configuration file.
            </p>
            <p className="text-blue-600 dark:text-blue-400 font-medium">
              Important: The managers config file expects an ARRAY of these config objects. If this is the only manager,
              surround it with [ and ] brackets in the server config file.
            </p>
          </div>
        </div>
      </div>

      {/* JSON Configuration */}
      <div className="relative">
        <div className="bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
          {/* Header with Copy Button */}
          <div className="flex items-center justify-between px-4 py-3 bg-gray-100 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
            <h3 className="text-sm font-medium text-gray-900 dark:text-white">Manager Configuration</h3>
            <button
              onClick={handleCopy}
              className={`flex items-center space-x-2 px-3 py-1.5 text-sm rounded-md transition-colors ${
                copied
                  ? "bg-green-100 dark:bg-green-900/20 text-green-700 dark:text-green-300"
                  : "bg-blue-100 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 hover:bg-blue-200 dark:hover:bg-blue-900/40"
              }`}
            >
              {copied ? (
                <>
                  <FiCheck className="w-4 h-4" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <FiCopy className="w-4 h-4" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          {/* JSON Content */}
          <div className="p-4 overflow-hidden">
            <pre className="text-sm text-gray-800 dark:text-gray-200 overflow-x-auto whitespace-pre-wrap break-words max-w-full">
              <code className="block">{JSON.stringify(managerConfig, null, 2)}</code>
            </pre>
          </div>
        </div>
      </div>

      {/* Additional Information */}
      <div className="bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4">
        <h4 className="text-sm font-medium text-gray-900 dark:text-white mb-2">Configuration Details</h4>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">Manager ID</dt>
            <dd className="mt-1 text-sm text-gray-900 dark:text-white font-mono">{managerConfig.id}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">Name</dt>
            <dd className="mt-1 text-sm text-gray-900 dark:text-white">{managerConfig.name}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">Created</dt>
            <dd className="mt-1 text-sm text-gray-900 dark:text-white">
              {new Date(managerConfig.createdAt).toLocaleString()}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">Updated</dt>
            <dd className="mt-1 text-sm text-gray-900 dark:text-white">
              {new Date(managerConfig.updatedAt).toLocaleString()}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
};

export default SecuritySection;
