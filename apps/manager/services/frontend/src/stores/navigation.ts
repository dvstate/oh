import { atom } from "nanostores";
import type { NavigationState } from "../types";

// Navigation state store
export const navigationStore = atom<NavigationState>({
  isMobileMenuOpen: false,
  activeMenuItem: null,
});

// Navigation actions
export const setMobileMenuOpen = (isOpen: boolean) => {
  navigationStore.set({
    ...navigationStore.get(),
    isMobileMenuOpen: isOpen,
  });
};

export const toggleMobileMenu = () => {
  const currentState = navigationStore.get();
  setMobileMenuOpen(!currentState.isMobileMenuOpen);
};

export const setActiveMenuItem = (menuItemId: string | null) => {
  navigationStore.set({
    ...navigationStore.get(),
    activeMenuItem: menuItemId,
  });
};

export const closeMobileMenu = () => {
  setMobileMenuOpen(false);
};

// Helper to close mobile menu when navigating
export const navigateAndCloseMobileMenu = (url: string) => {
  closeMobileMenu();
  // Navigation will be handled by Astro's routing
  if (typeof window !== "undefined") {
    window.location.href = url;
  }
};
