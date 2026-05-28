import React from "react";
import { config } from "../../config";

const Footer: React.FC = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex flex-col md:flex-row justify-between items-center space-y-4 md:space-y-0">
          {/* Left side - App info */}
          <div className="flex flex-col md:flex-row items-center space-y-2 md:space-y-0 md:space-x-6">
            <div className="text-sm text-gray-600 dark:text-gray-400">
              <span className="font-medium">{config.app.name}</span>
              <span className="ml-2">{config.app.version}</span>
            </div>
            <div className="text-sm text-gray-500 dark:text-gray-500">
              {config.app.description}
            </div>
          </div>

          {/* Right side - Copyright and stage info */}
          <div className="flex flex-col md:flex-row items-center space-y-2 md:space-y-0 md:space-x-6">
            {/* Stage indicator (only show in non-production) */}
            {!config.isProduction && (
              <div className="flex items-center space-x-2">
                <div
                  className={`w-2 h-2 rounded-full ${
                    config.isDevelopment
                      ? "bg-green-500"
                      : config.isTesting
                      ? "bg-yellow-500"
                      : config.isStaging
                      ? "bg-orange-500"
                      : "bg-gray-500"
                  }`}
                ></div>
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  {config.stage}
                </span>
              </div>
            )}

            {/* Copyright */}
            <div className="text-sm text-gray-500 dark:text-gray-500">
              © {currentYear} HII
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
