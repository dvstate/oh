import React from "react";
import type { AdminSection } from "./AdminLayout";
import AdminUserManagement from "../auth/AdminUserManagement";
import ServerManagement from "./ServerManagement";
import SecuritySection from "./SecuritySection";
import SystemSettingsSection from "./SystemSettingsSection";
import { FiSettings, FiFileText } from "react-icons/fi";

interface AdminContentProps {
  activeSection: AdminSection;
}

const AdminContent: React.FC<AdminContentProps> = ({ activeSection }) => {
  const renderContent = () => {
    switch (activeSection) {
      case "system-settings":
        return <SystemSettingsSection />;

      case "user-management":
        return <AdminUserManagement />;

      case "server-management":
        return <ServerManagement />;

      case "security":
        return <SecuritySection />;

      default:
        return (
          <div className="text-center py-12">
            <div className="w-16 h-16 bg-gray-100 dark:bg-gray-700 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-2xl text-gray-400">?</span>
            </div>
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">Section Not Found</h3>
            <p className="text-gray-500 dark:text-gray-400">The requested admin section could not be found.</p>
          </div>
        );
    }
  };

  return <div className="w-full">{renderContent()}</div>;
};

export default AdminContent;
