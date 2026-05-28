import { atom } from 'nanostores';
import type { AppState } from '../types';
import { config } from '../config';

// App state store
export const appStore = atom<AppState>({
  theme: config.ui.defaultTheme,
  isLoading: false,
  error: null,
});

// App actions
export const setLoading = (isLoading: boolean) => {
  appStore.set({
    ...appStore.get(),
    isLoading,
  });
};

export const setError = (error: string | null) => {
  appStore.set({
    ...appStore.get(),
    error,
  });
};

export const clearError = () => {
  setError(null);
};

export const setAppTheme = (theme: 'light' | 'dark') => {
  appStore.set({
    ...appStore.get(),
    theme,
  });
};

// Helper functions
export const showError = (message: string, duration: number = 5000) => {
  setError(message);
  
  // Auto-clear error after duration
  if (duration > 0) {
    setTimeout(() => {
      clearError();
    }, duration);
  }
};

export const withLoading = async <T>(asyncFn: () => Promise<T>): Promise<T> => {
  setLoading(true);
  try {
    const result = await asyncFn();
    clearError(); // Clear any previous errors on success
    return result;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'An unexpected error occurred';
    setError(errorMessage);
    throw error;
  } finally {
    setLoading(false);
  }
};
