import type { MenuItem } from "../types";

export const desktopUserMenuConfig: MenuItem[] = [
  {
    id: "settings",
    type: "button",
    icon: "FiSettings",
    label: "User Settings",
    url: "/settings?section=general",
    requiresAuth: true,
  },
  {
    id: "health-checks",
    type: "button",
    icon: "FiActivity",
    label: "Health Check Repository",
    description: "Your private health check collection",
    url: "/settings?section=health-checks",
    requiresAuth: true,
  },
  {
    id: "separator-2",
    type: "separator",
  },
  {
    id: "logout",
    type: "button",
    icon: "FiLogOut",
    label: "Sign out",
    description: "Sign out of your account",
    url: "#logout",
  },
];

export default desktopUserMenuConfig;
