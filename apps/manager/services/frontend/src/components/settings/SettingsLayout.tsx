import React from "react";
import { useStore } from "@nanostores/react";
import { settingsState, settingsActions } from "../../stores/settings";
import type { SettingsSection } from "../../types";
import SettingsSidebar from "./SettingsSidebar";
import SettingsContent from "./SettingsContent";

const SettingsLayout: React.FC = () => {
  const { activeSection, hasUnsavedChanges, isLoading } = useStore(settingsState);

  // Handle URL parameters to set initial section
  React.useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const sectionParam = urlParams.get("section");

    if (sectionParam) {
      // Validate that the section parameter is a valid SettingsSection
      const validSections: SettingsSection[] = ["general", "health-checks", "import-export"];
      if (validSections.includes(sectionParam as SettingsSection)) {
        settingsActions.setActiveSection(sectionParam as SettingsSection);
      }
    }
  }, []);

  const handleSave = async () => {
    await settingsActions.saveSettings();
  };

  const handleDiscard = () => {
    settingsActions.discardChanges();
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">User Settings</h1>
          <p className="mt-2 text-gray-600 dark:text-gray-400">Manage your personal settings and preferences.</p>
        </div>

        {/* Main Content */}
        <div className="bg-white dark:bg-gray-800 shadow-sm rounded-lg overflow-hidden">
          <div className="flex flex-col lg:flex-row min-h-[600px]">
            {/* Sidebar */}
            <div className="lg:w-64 lg:flex-shrink-0 border-b lg:border-b-0 lg:border-r border-gray-200 dark:border-gray-700">
              <SettingsSidebar />
            </div>

            {/* Content Area */}
            <div className="flex-1 flex flex-col">
              <div className="flex-1 p-6 lg:p-8">
                <SettingsContent />
              </div>

              {/* Action Bar */}
              {hasUnsavedChanges && (
                <div className="border-t border-gray-200 dark:border-gray-700 px-6 py-4 bg-gray-50 dark:bg-gray-800">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center text-sm text-amber-600 dark:text-amber-400">
                      <svg className="w-4 h-4 mr-2" fill="currentColor" viewBox="0 0 20 20">
                        <path
                          fillRule="evenodd"
                          d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                          clipRule="evenodd"
                        />
                      </svg>
                      You have unsaved changes
                    </div>
                    <div className="flex space-x-3">
                      <button
                        onClick={handleDiscard}
                        disabled={isLoading}
                        className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-md hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Discard
                      </button>
                      <button
                        onClick={handleSave}
                        disabled={isLoading}
                        className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isLoading ? "Saving..." : "Save Changes"}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsLayout;
