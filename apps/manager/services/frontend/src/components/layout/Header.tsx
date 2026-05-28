import React, { useEffect, useState, useRef } from "react";
import { useStore } from "@nanostores/react";
import { FiMenu, FiSun, FiMoon, FiUser, FiLogOut, FiChevronDown } from "react-icons/fi";
import * as Icons from "react-icons/fi";
import { themeStore, toggleTheme, initializeTheme } from "../../stores/theme";
import { navigationStore, toggleMobileMenu } from "../../stores/navigation";
import { healthStore, getOverallHealthStatus } from "../../stores/health";
import { isAuthenticated, currentUser, authActions } from "../../stores/auth";
import DesktopNavigation from "../navigation/DesktopNavigation";
import MobileNavigation from "../navigation/MobileNavigation";
import StatusIndicator from "../navigation/StatusIndicator";
import { desktopUserMenuConfig } from "../../config/user-menu-desktop";
import { mobileUserMenuConfig } from "../../config/user-menu-mobile";
import { config } from "../../config";
import { getUserDisplayName, getUserInitials, getUserGroupBadgeClasses } from "../../util/user-display";
import { getUserGroupDisplayName } from "../../types/auth";
import logger from "../../lib/logger";

const Header: React.FC = () => {
  const theme = useStore(themeStore);
  const navigationState = useStore(navigationStore);
  const healthState = useStore(healthStore);
  const authenticated = useStore(isAuthenticated);
  const user = useStore(currentUser);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const userDropdownRef = useRef<HTMLDivElement>(null);

  const overallStatus = getOverallHealthStatus();

  // Initialize theme store to match DOM state on component mount
  useEffect(() => {
    initializeTheme();
  }, []);

  // Close user dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (userDropdownRef.current && !userDropdownRef.current.contains(event.target as Node)) {
        setUserDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleThemeToggle = () => {
    toggleTheme();
  };

  const handleMobileMenuToggle = () => {
    toggleMobileMenu();
  };

  const handleLogout = async () => {
    try {
      await authActions.logout();
      setUserDropdownOpen(false);
    } catch (error) {
      logger.error("Logout failed", error instanceof Error ? error : new Error(String(error)));
    }
  };

  const formatLastLogin = (dateString: string | null) => {
    if (!dateString) return "Never";
    return new Date(dateString).toLocaleDateString();
  };

  const renderIcon = (iconName?: string) => {
    if (!iconName) return null;
    const IconComponent = (Icons as any)[iconName];
    return IconComponent ? <IconComponent className="w-4 h-4" /> : null;
  };

  const handleUserMenuItemClick = (item: any) => {
    if (item.id === "logout") {
      handleLogout();
    } else if (item.url && item.url !== "#logout") {
      // Navigate to the URL
      window.location.href = item.url;
    }
    setUserDropdownOpen(false);
  };

  const renderUserMenuItem = (item: any, isMobile: boolean = false) => {
    if (item.type === "separator") {
      return <div key={item.id} className="border-t border-gray-200 dark:border-gray-600 my-1" />;
    }

    if (item.type === "text") {
      return (
        <div key={item.id} className="px-4 py-2 text-sm text-gray-500 dark:text-gray-400">
          {item.label}
        </div>
      );
    }

    if (item.type === "button") {
      const isLogout = item.id === "logout";

      if (isMobile) {
        return (
          <button
            key={item.id}
            onClick={() => handleUserMenuItemClick(item)}
            className={`w-full flex items-center space-x-3 px-4 py-3 text-left rounded-lg transition-colors duration-200 ${
              isLogout
                ? "text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-900/20"
                : "text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
            }`}
          >
            {renderIcon(item.icon)}
            <span className="font-medium">{item.label}</span>
          </button>
        );
      }

      return (
        <button
          key={item.id}
          onClick={() => handleUserMenuItemClick(item)}
          className={`w-full flex items-center px-4 py-2 text-sm transition-colors duration-200 ${
            isLogout
              ? "text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-900/20"
              : "text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-700"
          }`}
        >
          {renderIcon(item.icon)}
          <span className="ml-3">{item.label}</span>
        </button>
      );
    }

    return null;
  };

  return (
    <>
      <header className="bg-white dark:bg-gray-800 shadow-sm border-b border-gray-200 dark:border-gray-700 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            {/* Logo and Desktop Navigation */}
            <div className="flex items-center flex-1">
              {/* Logo */}
              <div className="flex-shrink-0 flex items-center">
                <div className="w-8 h-8 bg-brand-primary rounded-lg flex items-center justify-center">
                  <span className="text-white font-bold text-sm">OH</span>
                </div>
                <div className="ml-3 hidden sm:block">
                  <h1 className="text-lg font-semibold text-gray-900 dark:text-white">{config.app.name}</h1>
                </div>
              </div>

              {/* Desktop Navigation */}
              <div className="hidden lg:block ml-8">
                <DesktopNavigation />
              </div>
            </div>

            {/* Right side items */}
            <div className="flex items-center space-x-4">
              {/* Status Indicator */}
              <StatusIndicator status={overallStatus} />

              {/* Theme Toggle */}
              <button
                onClick={handleThemeToggle}
                className="p-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors duration-200"
                aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              >
                {theme === "light" ? <FiMoon className="w-5 h-5" /> : <FiSun className="w-5 h-5" />}
              </button>

              {/* User Dropdown - Only show when authenticated */}
              {authenticated && user && (
                <div className="relative" ref={userDropdownRef}>
                  <button
                    onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                    className="flex items-center space-x-2 p-2 text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors duration-200"
                  >
                    <div className="w-8 h-8 bg-blue-100 dark:bg-blue-900 rounded-full flex items-center justify-center">
                      <span className="text-sm font-medium text-blue-600 dark:text-blue-400">
                        {getUserInitials(user)}
                      </span>
                    </div>
                    <FiChevronDown
                      className={`w-4 h-4 transition-transform duration-200 ${userDropdownOpen ? "rotate-180" : ""}`}
                    />
                  </button>

                  {/* Desktop User Dropdown Menu */}
                  {userDropdownOpen && (
                    <div className="hidden md:block absolute right-0 mt-2 w-64 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 py-1 z-50">
                      {/* User Info Header */}
                      <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-600">
                        <div className="flex items-center space-x-3">
                          <div className="flex-shrink-0">
                            <div className="h-8 w-8 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center">
                              <span className="text-sm font-medium text-blue-600 dark:text-blue-400">
                                {getUserInitials(user)}
                              </span>
                            </div>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                              {getUserDisplayName(user)}
                            </p>
                            <p className="text-sm text-gray-500 dark:text-gray-400 truncate">@{user.username}</p>
                            <p className="text-xs text-gray-400 dark:text-gray-500 truncate">
                              Last login: {formatLastLogin(user.last_login)}
                            </p>
                          </div>
                        </div>
                      </div>
                      {desktopUserMenuConfig.map((item) => renderUserMenuItem(item, false))}
                    </div>
                  )}

                  {/* Mobile User Dropdown Menu - styled like mobile navigation */}
                  {userDropdownOpen && (
                    <div className="md:hidden fixed inset-0 z-50">
                      {/* Overlay */}
                      <div
                        className="fixed inset-0 bg-black bg-opacity-50"
                        onClick={() => setUserDropdownOpen(false)}
                        aria-hidden="true"
                      />

                      {/* Mobile Menu Panel */}
                      <div className="fixed right-0 top-0 h-full w-80 max-w-sm bg-white dark:bg-gray-800 shadow-xl transform transition-transform duration-300 ease-in-out">
                        {/* Header */}
                        <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
                          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Account</h2>
                          <button
                            onClick={() => setUserDropdownOpen(false)}
                            className="p-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors duration-200"
                            aria-label="Close user menu"
                          >
                            <FiChevronDown className="w-5 h-5 rotate-180" />
                          </button>
                        </div>

                        {/* Menu Items */}
                        <nav className="flex-1 px-4 py-4 space-y-1 overflow-y-auto">
                          {mobileUserMenuConfig.map((item) => renderUserMenuItem(item, true))}
                        </nav>

                        {/* Footer */}
                        <div className="p-4 border-t border-gray-200 dark:border-gray-700">
                          <div className="text-xs text-gray-500 dark:text-gray-400 text-center">
                            Odyssey Health Monitor
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Mobile menu button */}
              <button
                onClick={handleMobileMenuToggle}
                className="lg:hidden p-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors duration-200"
                aria-label="Open mobile menu"
              >
                <FiMenu className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Navigation */}
      <MobileNavigation />
    </>
  );
};

export default Header;
