import type { MenuItem } from "../types";

export const mobileUserMenuConfig: MenuItem[] = [
  {
    id: "help",
    type: "button",
    icon: "FiHelpCircle",
    label: "Help",
    description: "Access help and support resources",
    url: "/help",
  },
  {
    id: "separator-1",
    type: "separator",
  },
  {
    id: "logout",
    type: "button",
    icon: "FiLogOut",
    label: "Sign out",
    url: "#logout",
  },
];

export default mobileUserMenuConfig;
