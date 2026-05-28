import React, { useState, useRef, useEffect } from "react";
import { useStore } from "@nanostores/react";
import * as Icons from "react-icons/fi";
import { navigationStore, setActiveMenuItem } from "../../stores/navigation";
import { isAuthenticated, currentUser, isAdminStore } from "../../stores/auth";
import { desktopNavigationConfig } from "../../config/navigation-desktop";
import type { MenuItem } from "../../types";

const DesktopNavigation: React.FC = () => {
  const navigationState = useStore(navigationStore);
  const authenticated = useStore(isAuthenticated);
  const user = useStore(currentUser);
  const isAdmin = useStore(isAdminStore);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const dropdownRefs = useRef<{ [key: string]: HTMLDivElement | null }>({});

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (openDropdown) {
        const dropdownElement = dropdownRefs.current[openDropdown];
        if (
          dropdownElement &&
          !dropdownElement.contains(event.target as Node)
        ) {
          setOpenDropdown(null);
        }
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [openDropdown]);

  const handleMenuItemClick = (item: MenuItem) => {
    if (item.children && item.children.length > 0) {
      // Toggle dropdown for items with children
      setOpenDropdown(openDropdown === item.id ? null : item.id);
    } else if (item.url) {
      // Navigate to URL for items without children
      setActiveMenuItem(item.id);
      setOpenDropdown(null);
      window.location.href = item.url;
    }
  };

  const handleSubMenuItemClick = (item: MenuItem) => {
    if (item.url) {
      setActiveMenuItem(item.id);
      setOpenDropdown(null);
      window.location.href = item.url;
    }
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
    return items
      .filter((item) => {
        if (!shouldShowMenuItem(item)) return false;

        // If item has children, filter them too
        if (item.children) {
          const filteredChildren = filterMenuItems(item.children);
          // Only show parent if it has visible children or if it's a direct link
          return filteredChildren.length > 0 || item.url;
        }

        return true;
      })
      .map((item) => ({
        ...item,
        children: item.children ? filterMenuItems(item.children) : undefined,
      }));
  };

  const renderIcon = (iconName?: string) => {
    if (!iconName) return null;
    const IconComponent = (Icons as any)[iconName];
    return IconComponent ? <IconComponent className="w-4 h-4" /> : null;
  };

  const renderMenuItem = (item: MenuItem) => {
    const hasChildren = item.children && item.children.length > 0;
    const isOpen = openDropdown === item.id;
    const isActive = navigationState.activeMenuItem === item.id;

    return (
      <div
        key={item.id}
        className="relative"
        ref={(el) => {
          dropdownRefs.current[item.id] = el;
        }}
      >
        <button
          onClick={() => handleMenuItemClick(item)}
          className={`
            flex items-center space-x-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors duration-200
            ${
              isActive
                ? "bg-brand-primary text-white"
                : "text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
            }
          `}
        >
          {renderIcon(item.icon)}
          <span>{item.label}</span>
          {hasChildren && (
            <Icons.FiChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${
                isOpen ? "rotate-180" : ""
              }`}
            />
          )}
        </button>

        {/* Dropdown Menu */}
        {hasChildren && isOpen && (
          <div className="dropdown-menu">
            <div className="py-1">
              {item.children?.map((subItem) => {
                if (subItem.type === "separator") {
                  return (
                    <div
                      key={subItem.id}
                      className="border-t border-gray-200 dark:border-gray-600 my-1"
                    />
                  );
                }

                return (
                  <button
                    key={subItem.id}
                    onClick={() => handleSubMenuItemClick(subItem)}
                    className="dropdown-item w-full text-left"
                  >
                    <div className="flex items-center space-x-3">
                      {renderIcon(subItem.icon)}
                      <div className="flex-1">
                        <div className="font-medium">{subItem.label}</div>
                        {subItem.description && (
                          <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                            {subItem.description}
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const filteredItems = filterMenuItems(desktopNavigationConfig.items);

  return (
    <nav className="flex items-center space-x-1">
      {filteredItems.map(renderMenuItem)}
    </nav>
  );
};

export default DesktopNavigation;
