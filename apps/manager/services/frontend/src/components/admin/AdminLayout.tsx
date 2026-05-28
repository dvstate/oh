import React from "react";
import { useStore } from "@nanostores/react";
import { currentUser, isAdminStore } from "../../stores/auth";
import AdminSidebar from "./AdminSidebar";
import AdminContent from "./AdminContent";

export type AdminSection = "system-settings" | "user-management" | "server-management" | "security" | "audit-logs";

interface AdminState {
  activeSection: AdminSection;
}

// Simple state management for admin sections
const adminState = {
  activeSection: "user-management" as AdminSection,
};

const AdminLayout: React.FC = () => {
  const user = useStore(currentUser);
  const isAdmin = useStore(isAdminStore);
  const [activeSection, setActiveSection] = React.useState<AdminSection>("user-management");

  // Handle URL parameters to set initial section
  React.useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const sectionParam = urlParams.get("section");

    if (sectionParam) {
      // Validate that the section parameter is a valid AdminSection
      const validSections: AdminSection[] = [
        "system-settings",
        "user-management",
        "server-management",
        "security",
        "audit-logs",
      ];
      if (validSections.includes(sectionParam as AdminSection)) {
        setActiveSection(sectionParam as AdminSection);
      }
    }
  }, []);

  // Check if current user is admin
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-8 text-center">
            <div className="w-16 h-16 mx-auto mb-4 bg-red-100 dark:bg-red-900/40 rounded-full flex items-center justify-center">
              <svg
                className="w-8 h-8 text-red-600 dark:text-red-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"
                />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-red-800 dark:text-red-200 mb-2">Access Denied</h1>
            <p className="text-red-700 dark:text-red-300 mb-4">
              Administrator privileges are required to access this page.
            </p>
            <p className="text-red-600 dark:text-red-400 text-sm">
              Please contact your system administrator if you believe you should have access.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const handleSectionChange = (section: AdminSection) => {
    setActiveSection(section);
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Administration</h1>
          <p className="mt-2 text-gray-600 dark:text-gray-400">
            Manage users, system settings, and perform administrative functions.
          </p>
        </div>

        {/* Main Content */}
        <div className="bg-white dark:bg-gray-800 shadow-sm rounded-lg overflow-hidden">
          <div className="flex flex-col lg:flex-row min-h-[600px]">
            {/* Sidebar */}
            <div className="lg:w-64 lg:flex-shrink-0 border-b lg:border-b-0 lg:border-r border-gray-200 dark:border-gray-700">
              <AdminSidebar activeSection={activeSection} onSectionChange={handleSectionChange} />
            </div>

            {/* Content Area */}
            <div className="flex-1 flex flex-col">
              <div className="flex-1 p-6 lg:p-8">
                <AdminContent activeSection={activeSection} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminLayout;
