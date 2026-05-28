import { atom } from 'nanostores';
import type { Theme } from '../types';
import { config } from '../config';

// Theme store
export const themeStore = atom<Theme>(config.ui.defaultTheme);

// Theme actions
export const setTheme = (theme: Theme) => {
  themeStore.set(theme);
  
  // Persist theme to localStorage
  if (typeof window !== 'undefined') {
    localStorage.setItem('odyssey-theme', theme);
    
    // Update document class for Tailwind dark mode
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }
};

export const toggleTheme = () => {
  const currentTheme = themeStore.get();
  const newTheme = currentTheme === 'light' ? 'dark' : 'light';
  setTheme(newTheme);
};

// Initialize theme from localStorage on client side
export const initializeTheme = () => {
  if (typeof window !== 'undefined') {
    const savedTheme = localStorage.getItem('odyssey-theme') as Theme;
    if (savedTheme && (savedTheme === 'light' || savedTheme === 'dark')) {
      setTheme(savedTheme);
    } else {
      // Check system preference
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      setTheme(prefersDark ? 'dark' : 'light');
    }
  }
};
