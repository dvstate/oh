import React from "react";
import { useStore } from "@nanostores/react";
import { settingsState, settingsActions } from "../../stores/settings";
import type { SettingsSection } from "../../types";
import { FiSliders, FiServer, FiInfo, FiDownload, FiDatabase, FiFolder, FiMove } from "react-icons/fi";

interface SidebarItem {
  id: SettingsSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
}

const sidebarItems: SidebarItem[] = [
  {
    id: "general",
    label: "General",
    icon: FiSliders,
    description: "Application preferences",
  },
  {
    id: "health-checks",
    label: "Health Check Repository",
    icon: FiDatabase,
    description: "Your personal collection of health checks",
  },
  {
    id: "import-export",
    label: "Import / Export",
    icon: FiDownload,
    description: "Export and import settings",
  },
];

const SettingsSidebar: React.FC = () => {
  const { activeSection } = useStore(settingsState);

  const handleSectionChange = (section: SettingsSection) => {
    settingsActions.setActiveSection(section);
  };

  return (
    <nav className="p-4 lg:p-6">
      <div className="space-y-1">
        {sidebarItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;

          return (
            <button
              key={item.id}
              onClick={() => handleSectionChange(item.id)}
              className={`w-full text-left px-3 py-3 rounded-lg transition-colors duration-200 group ${
                isActive
                  ? "bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
                  : "text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 hover:text-gray-900 dark:hover:text-white"
              }`}
            >
              <div className="flex items-start space-x-3">
                <Icon
                  className={`w-5 h-5 mt-0.5 flex-shrink-0 ${
                    isActive
                      ? "text-blue-600 dark:text-blue-400"
                      : "text-gray-400 dark:text-gray-500 group-hover:text-gray-600 dark:group-hover:text-gray-400"
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <div
                    className={`text-sm font-medium ${
                      isActive ? "text-blue-700 dark:text-blue-300" : "text-gray-900 dark:text-white"
                    }`}
                  >
                    {item.label}
                  </div>
                  <div
                    className={`text-xs mt-1 ${
                      isActive ? "text-blue-600 dark:text-blue-400" : "text-gray-500 dark:text-gray-400"
                    }`}
                  >
                    {item.description}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export default SettingsSidebar;
