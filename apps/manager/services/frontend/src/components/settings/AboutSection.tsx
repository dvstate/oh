import React from "react";
import { FiInfo, FiGithub, FiHeart, FiCode, FiShield, FiAlertTriangle } from "react-icons/fi";
import logger from "../../lib/logger";

const AboutSection: React.FC = () => {
  const [buildInfo, setBuildInfo] = React.useState<any>(null);
  const [buildInfoError, setBuildInfoError] = React.useState<string | null>(null);

  React.useEffect(() => {
    // Try to load build info
    import("../../generated/build-info.ts")
      .then((module) => {
        setBuildInfo(module.buildInfo);
      })
      .catch((error) => {
        setBuildInfoError("Build information not available in development mode");
        logger.warning("Build info not available", error instanceof Error ? error : new Error(String(error)));
      });
  }, []);

  const formatDate = (dateString: string) => {
    try {
      return new Date(dateString).toLocaleString();
    } catch {
      return dateString;
    }
  };

  const getEnvironmentBadge = (env: string) => {
    const isDev = env === "development";
    return (
      <span
        className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
          isDev
            ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-400"
            : "bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400"
        }`}
      >
        {isDev && <FiAlertTriangle className="w-3 h-3 mr-1" />}
        {env.charAt(0).toUpperCase() + env.slice(1)}
      </span>
    );
  };
  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white">About Odyssey Health Monitor</h2>
        <p className="mt-2 text-gray-600 dark:text-gray-400">Information about this application and its components.</p>
      </div>

      {/* Application Info */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6">
        <div className="flex items-center space-x-3 mb-4">
          <div className="flex items-center justify-center w-8 h-8 bg-blue-100 dark:bg-blue-900/20 rounded-lg">
            <FiInfo className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <h3 className="text-lg font-medium text-gray-900 dark:text-white">Application Information</h3>
        </div>

        {buildInfoError && (
          <div className="mb-6 p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
            <div className="flex items-center">
              <FiAlertTriangle className="w-4 h-4 text-yellow-600 dark:text-yellow-400 mr-2" />
              <p className="text-sm text-yellow-800 dark:text-yellow-200">{buildInfoError}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Version</h4>
            <p className="text-sm text-gray-600 dark:text-gray-400">{buildInfo?.version || "v0.0.1-dev"}</p>
          </div>

          <div>
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Build Date</h4>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              {buildInfo?.buildDate ? formatDate(buildInfo.buildDate) : new Date().toLocaleDateString()}
            </p>
          </div>

          <div>
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Environment</h4>
            <div className="flex items-center space-x-2">
              {buildInfo?.environment ? (
                getEnvironmentBadge(buildInfo.environment)
              ) : (
                <span className="text-sm text-gray-600 dark:text-gray-400">Development</span>
              )}
            </div>
          </div>

          <div>
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Node Version</h4>
            <p className="text-sm text-gray-600 dark:text-gray-400">{buildInfo?.nodeVersion || "v20.x"}</p>
          </div>

          {buildInfo?.gitCommit && (
            <div>
              <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Git Commit</h4>
              <div className="flex items-center space-x-2">
                <code className="text-sm font-mono text-gray-600 dark:text-gray-400 bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded">
                  {buildInfo.gitCommitShort}
                </code>
                {buildInfo.version?.includes("-dirty") && (
                  <span className="text-xs text-orange-600 dark:text-orange-400">(modified)</span>
                )}
              </div>
            </div>
          )}

          {buildInfo?.gitBranch && (
            <div>
              <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Git Branch</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">{buildInfo.gitBranch}</p>
            </div>
          )}
        </div>

        <div className="mt-6">
          <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Description</h4>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Odyssey Health Monitor is a web-based application for monitoring system health and prognostic indicators. It
            aggregates health information from multiple Odyssey Health Server instances and presents the data in an
            organized, hierarchical format.
          </p>
        </div>
      </div>

      {/* System Requirements */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6">
        <div className="flex items-center space-x-3 mb-4">
          <div className="flex items-center justify-center w-8 h-8 bg-orange-100 dark:bg-orange-900/20 rounded-lg">
            <FiShield className="w-4 h-4 text-orange-600 dark:text-orange-400" />
          </div>
          <h3 className="text-lg font-medium text-gray-900 dark:text-white">System Requirements</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">Browser Support</h4>
            <ul className="space-y-2 text-sm text-gray-600 dark:text-gray-400">
              <li>• Chrome 90+</li>
              <li>• Firefox 88+</li>
              <li>• Safari 14+</li>
              <li>• Edge 90+</li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">Server Requirements</h4>
            <ul className="space-y-2 text-sm text-gray-600 dark:text-gray-400">
              <li>• Docker 20.10+</li>
              <li>• Node.js 18+ (development)</li>
              <li>• 512MB RAM minimum</li>
              <li>• Network access to health servers</li>
            </ul>
          </div>
        </div>
      </div>

      {/* License & Credits */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6">
        <div className="flex items-center space-x-3 mb-4">
          <div className="flex items-center justify-center w-8 h-8 bg-gray-100 dark:bg-gray-700 rounded-lg">
            <FiGithub className="w-4 h-4 text-gray-600 dark:text-gray-400" />
          </div>
          <h3 className="text-lg font-medium text-gray-900 dark:text-white">License & Credits</h3>
        </div>

        <div className="space-y-4">
          <div>
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">License</h4>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              This software is proprietary and confidential property owned by Huntington Ingalls Industries. All rights
              reserved.
            </p>
          </div>

          <div>
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Open Source Dependencies</h4>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              This application is built using various open source libraries and frameworks. See the package.json file
              for a complete list of dependencies and their licenses.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AboutSection;
