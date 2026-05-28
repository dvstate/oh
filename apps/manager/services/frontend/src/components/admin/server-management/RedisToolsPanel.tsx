import React, { useState } from "react";
import { FiTrash2, FiAlertTriangle, FiCheck } from "react-icons/fi";

interface RedisToolsPanelProps {
  serverId: string;
  onClearAuthCache: () => Promise<void>;
}

const RedisToolsPanel: React.FC<RedisToolsPanelProps> = ({ serverId, onClearAuthCache }) => {
  const [isClearing, setIsClearing] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClearCache = async () => {
    setIsClearing(true);
    setError(null);
    setSuccess(false);

    try {
      await onClearAuthCache();
      setSuccess(true);
      setShowConfirmation(false);

      // Clear success message after 5 seconds
      setTimeout(() => {
        setSuccess(false);
      }, 5000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to clear auth cache");
      setShowConfirmation(false);
    } finally {
      setIsClearing(false);
    }
  };

  const handleConfirm = () => {
    setShowConfirmation(true);
  };

  const handleCancel = () => {
    setShowConfirmation(false);
    setError(null);
  };

  return (
    <div className="flex-1 p-6">
      {/* Header */}
      <div className="mb-6">
        <h4 className="text-lg font-medium text-gray-900 dark:text-white">Redis Cache Management</h4>
        <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
          Manage Redis cache data and perform maintenance operations
        </p>
      </div>

      {/* Success Message */}
      {success && (
        <div className="mb-6 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-4">
          <div className="flex items-center">
            <FiCheck className="w-5 h-5 text-green-600 dark:text-green-400 mr-3" />
            <div>
              <h5 className="text-sm font-medium text-green-800 dark:text-green-200">Cache Cleared Successfully</h5>
              <p className="text-sm text-green-700 dark:text-green-300 mt-1">
                All authentication cache data has been cleared from Redis.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="mb-6 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
          <div className="flex items-center">
            <FiAlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 mr-3" />
            <div>
              <h5 className="text-sm font-medium text-red-800 dark:text-red-200">Operation Failed</h5>
              <p className="text-sm text-red-700 dark:text-red-300 mt-1">{error}</p>
            </div>
          </div>
        </div>
      )}

      {/* Clear Auth Cache Section */}
      <div className="bg-gray-50 dark:bg-gray-900/50 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-start">
          <FiTrash2 className="w-6 h-6 text-red-600 dark:text-red-400 mr-4 mt-1 flex-shrink-0" />
          <div className="flex-1">
            <h5 className="text-lg font-medium text-gray-900 dark:text-white mb-3">Clear Auth Cache</h5>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4 leading-relaxed">
              This will reset all cached authentication related data stored in Redis. This includes JWT tokens, session
              data, and other auth-related cache entries. Users may need to re-authenticate after this operation is
              performed.
            </p>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-6 leading-relaxed">
              <strong>Warning:</strong> This action will immediately invalidate all active user sessions and cached
              authentication data. Use this operation carefully, especially in production environments.
            </p>

            {!showConfirmation ? (
              <button
                onClick={handleConfirm}
                disabled={isClearing}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200"
              >
                <FiTrash2 className="w-4 h-4 mr-2" />
                Clear Auth Cache
              </button>
            ) : (
              <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
                <div className="flex items-start">
                  <FiAlertTriangle className="w-5 h-5 text-yellow-600 dark:text-yellow-400 mr-3 mt-0.5 flex-shrink-0" />
                  <div className="flex-1">
                    <h6 className="text-sm font-medium text-yellow-800 dark:text-yellow-200 mb-2">
                      Confirm Cache Clear Operation
                    </h6>
                    <p className="text-sm text-yellow-700 dark:text-yellow-300 mb-4">
                      Are you sure you want to clear all authentication cache data? This action cannot be undone and
                      will affect all users currently authenticated with this server.
                    </p>
                    <div className="flex items-center space-x-3">
                      <button
                        onClick={handleClearCache}
                        disabled={isClearing}
                        className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200"
                      >
                        {isClearing ? (
                          <>
                            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                            Clearing Cache...
                          </>
                        ) : (
                          <>
                            <FiTrash2 className="w-4 h-4 mr-2" />
                            Yes, Clear Cache
                          </>
                        )}
                      </button>
                      <button
                        onClick={handleCancel}
                        disabled={isClearing}
                        className="inline-flex items-center px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default RedisToolsPanel;
