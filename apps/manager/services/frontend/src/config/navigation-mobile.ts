import type { NavigationConfig } from "../types";

export const mobileNavigationConfig: NavigationConfig = {
  items: [
    {
      id: "missions",
      type: "button",
      icon: "FiTarget",
      label: "Missions",
      url: "/missions",
      requiresAuth: true,
    },
    {
      id: "alerts",
      type: "button",
      icon: "FiAlertTriangle",
      label: "Alerts",
      url: "/alerts",
      requiresAuth: true,
    },
    {
      id: "overview",
      type: "button",
      icon: "FaChartBar",
      label: "Overview",
      url: "/",
      requiresAuth: true,
    },
    {
      id: "tools",
      type: "button",
      icon: "FiTool",
      label: "Tools",
      url: "/tools/tail-sensors",
      requiresAuth: true,
    },
    {
      id: "ssh-terminal",
      type: "button",
      icon: "FiTerminal",
      label: "SSH Terminal",
      url: "/tools/ssh-terminal",
      requiresAdmin: true,
    },
    {
      id: "admin",
      type: "button",
      icon: "FiShield",
      label: "Admin",
      url: "/admin",
      requiresAdmin: true,
    },
    {
      id: "settings",
      type: "button",
      icon: "FiSettings",
      label: "Settings",
      url: "/settings",
      requiresAuth: true,
    },
    {
      id: "about",
      type: "button",
      icon: "FiInfo",
      label: "About",
      url: "/about",
      requiresAuth: false,
    },
  ],
};

export default mobileNavigationConfig;
