import React from "react";
import { FiUsers, FiDatabase, FiServer, FiInfo, FiLayers, FiKey } from "react-icons/fi";

interface VerticalSubsectionMenuProps {
  activeSubsection: "managers" | "publishers" | "redis" | "server-info" | "sensor-queue" | "redis-keys" | "redis-dump";
  onSubsectionChange: (
    subsection: "managers" | "publishers" | "redis" | "server-info" | "sensor-queue" | "redis-keys" | "redis-dump",
  ) => void;
  managerCount: number;
  publisherCount: number;
}

const VerticalSubsectionMenu: React.FC<VerticalSubsectionMenuProps> = ({
  activeSubsection,
  onSubsectionChange,
  managerCount,
  publisherCount,
}) => {
  const menuItems = [
    {
      id: "managers" as const,
      icon: FiUsers,
      label: "Managers",
      count: managerCount,
    },
    {
      id: "publishers" as const,
      icon: FiDatabase,
      label: "Publishers",
      count: publisherCount,
    },
    {
      id: "redis" as const,
      icon: FiServer,
      label: "Redis",
      count: null, // No count for Redis tools
    },
    {
      id: "sensor-queue" as const,
      icon: FiLayers,
      label: "Sensor Queue",
      count: null, // No count for Sensor Queue section
    },
    {
      id: "redis-keys" as const,
      icon: FiKey,
      label: "Redis Keys",
      count: null, // No count for Redis Keys section
    },
    {
      id: "redis-dump" as const,
      icon: FiDatabase,
      label: "Redis Dump",
      count: null, // No count for Redis Dump section
    },
    {
      id: "server-info" as const,
      icon: FiInfo,
      label: "Server Info",
      count: null, // No count for Info section
    },
  ];

  return (
    <div className="w-48 flex-shrink-0 bg-gray-50 dark:bg-gray-900/50 border-r border-gray-200 dark:border-gray-700">
      <div className="p-4">
        <nav className="space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSubsection === item.id;

            return (
              <button
                key={item.id}
                onClick={() => onSubsectionChange(item.id)}
                className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-colors duration-200 ${
                  isActive
                    ? "bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300"
                    : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-gray-200"
                }`}
              >
                <Icon className="w-4 h-4 mr-3 flex-shrink-0" />
                <span className="flex-1 text-left">{item.label}</span>
                {item.count !== null && (
                  <span
                    className={`ml-2 px-2 py-0.5 text-xs rounded-full ${
                      isActive
                        ? "bg-blue-200 dark:bg-blue-800 text-blue-800 dark:text-blue-200"
                        : "bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-400"
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
};

export default VerticalSubsectionMenu;
