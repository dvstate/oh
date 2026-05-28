import React, { useEffect } from "react";
import { useStore } from "@nanostores/react";
import { FiX } from "react-icons/fi";
import * as Icons from "react-icons/fi";
import {
  navigationStore,
  closeMobileMenu,
  setActiveMenuItem,
} from "../../stores/navigation";
import { isAuthenticated, currentUser, isAdminStore } from "../../stores/auth";
import { mobileNavigationConfig } from "../../config/navigation-mobile";
import type { MenuItem } from "../../types";

const MobileNavigation: React.FC = () => {
  const navigationState = useStore(navigationStore);
  const authenticated = useStore(isAuthenticated);
  const user = useStore(currentUser);
  const isAdmin = useStore(isAdminStore);

  // Close mobile menu on escape key
  useEffect(() => {
    const handleEscapeKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && navigationState.isMobileMenuOpen) {
        closeMobileMenu();
      }
    };

    document.addEventListener("keydown", handleEscapeKey);
    return () => {
      document.removeEventListener("keydown", handleEscapeKey);
    };
  }, [navigationState.isMobileMenuOpen]);

  // Prevent body scroll when mobile menu is open
  useEffect(() => {
    if (navigationState.isMobileMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }

    return () => {
      document.body.style.overflow = "unset";
    };
  }, [navigationState.isMobileMenuOpen]);

  const handleMenuItemClick = (item: MenuItem) => {
    if (item.url) {
      setActiveMenuItem(item.id);
      closeMobileMenu();
      window.location.href = item.url;
    }
  };

  const handleOverlayClick = () => {
    closeMobileMenu();
  };

  const shouldShowMenuItem = (item: MenuItem): boolean => {
    // Check authentication requirement first
    if (item.requiresAuth === true && !authenticated) {
      return false;
    }

    // Check admin requirement
    if (item.requiresAdmin === true) {
      // Admin requirement implies authentication requirement
      if (!isAdmin) {
        return false;
      }
    }

    // Show the item if all requirements are met
    return true;
  };

  const filterMenuItems = (items: MenuItem[]): MenuItem[] => {
    return items.filter(shouldShowMenuItem);
  };

  const renderIcon = (iconName?: string) => {
    if (!iconName) return null;
    const IconComponent = (Icons as any)[iconName];
    return IconComponent ? <IconComponent className="w-5 h-5" /> : null;
  };

  const renderMenuItem = (item: MenuItem) => {
    if (item.type === "separator") {
      return (
        <div
          key={item.id}
          className="border-t border-gray-200 dark:border-gray-600 my-2"
        />
      );
    }

    const isActive = navigationState.activeMenuItem === item.id;

    return (
      <button
        key={item.id}
        onClick={() => handleMenuItemClick(item)}
        className={`
          w-full flex items-center space-x-3 px-4 py-3 text-left rounded-lg transition-colors duration-200
          ${
            isActive
              ? "bg-brand-primary text-white"
              : "text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
          }
        `}
      >
        {renderIcon(item.icon)}
        <span className="font-medium">{item.label}</span>
      </button>
    );
  };

  if (!navigationState.isMobileMenuOpen) {
    return null;
  }

  return (
    <>
      {/* Overlay */}
      <div
        className="mobile-menu-overlay"
        onClick={handleOverlayClick}
        aria-hidden="true"
      />

      {/* Mobile Menu */}
      <div
        className={`mobile-menu ${
          navigationState.isMobileMenuOpen
            ? "translate-x-0"
            : "translate-x-full"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Menu
          </h2>
          <button
            onClick={closeMobileMenu}
            className="p-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors duration-200"
            aria-label="Close mobile menu"
          >
            <FiX className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 px-4 py-4 space-y-1 overflow-y-auto">
          {filterMenuItems(mobileNavigationConfig.items).map(renderMenuItem)}
        </nav>

        {/* Footer */}
        <div className="p-4 border-t border-gray-200 dark:border-gray-700">
          <div className="text-xs text-gray-500 dark:text-gray-400 text-center">
            Odyssey Health Monitor
          </div>
        </div>
      </div>
    </>
  );
};

export default MobileNavigation;
