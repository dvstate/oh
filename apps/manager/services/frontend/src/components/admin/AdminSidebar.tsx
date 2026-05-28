import React from "react";
import type { AdminSection } from "./AdminLayout";
import { FiUsers, FiServer, FiShield, FiSettings, FiFileText } from "react-icons/fi";

interface SidebarItem {
  id: AdminSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
}

const sidebarItems: SidebarItem[] = [
  {
    id: "system-settings",
    label: "System Settings",
    icon: FiSettings,
    description: "Manager ID and system configuration",
  },
  {
    id: "user-management",
    label: "User Management",
    icon: FiUsers,
    description: "Manage users and permissions",
  },
  {
    id: "server-management",
    label: "Server Management",
    icon: FiServer,
    description: "Manage remote Odyssey Servers",
  },
  {
    id: "security",
    label: "Security",
    icon: FiShield,
    description: "Manager configuration and keys",
  },
];

interface AdminSidebarProps {
  activeSection: AdminSection;
  onSectionChange: (section: AdminSection) => void;
}

const AdminSidebar: React.FC<AdminSidebarProps> = ({ activeSection, onSectionChange }) => {
  return (
    <nav className="p-4 lg:p-6">
      <div className="space-y-1">
        {sidebarItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;

          return (
            <button
              key={item.id}
              onClick={() => onSectionChange(item.id)}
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

export default AdminSidebar;
