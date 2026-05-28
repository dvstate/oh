/**
 * localStorage Mock for Node.js Testing Environment
 * Provides a simple Map-based implementation of localStorage API
 * for testing frontend services that depend on browser storage
 */

interface LocalStorageMock {
  store: Map<string, string>;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  clear(): void;
  get length(): number;
  key(index: number): string | null;
}

// Create localStorage mock implementation
const localStorageMock: LocalStorageMock = {
  store: new Map<string, string>(),

  getItem(key: string): string | null {
    return this.store.get(key) || null;
  },

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  },

  removeItem(key: string): void {
    this.store.delete(key);
  },

  clear(): void {
    this.store.clear();
  },

  get length(): number {
    return this.store.size;
  },

  key(index: number): string | null {
    const keys = Array.from(this.store.keys());
    return keys[index] || null;
  },
};

/**
 * Initialize localStorage mock in global scope
 * This makes localStorage available in Node.js testing environment
 */
export function initializeLocalStorageMock(): void {
  // Only initialize if localStorage doesn't already exist
  if (typeof global !== "undefined" && !(global as any).localStorage) {
    Object.defineProperty(global, "localStorage", {
      value: localStorageMock,
      writable: true,
      configurable: true,
    });
  }
}

/**
 * Clear localStorage between tests
 * Call this in test cleanup to ensure test isolation
 */
export function clearLocalStorageMock(): void {
  if ((global as any).localStorage) {
    (global as any).localStorage.clear();
  }
}

/**
 * Get current localStorage contents for debugging
 */
export function getLocalStorageContents(): Record<string, string> {
  const contents: Record<string, string> = {};
  if ((global as any).localStorage) {
    const localStorage = (global as any).localStorage;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key) {
        const value = localStorage.getItem(key);
        if (value) {
          contents[key] = value;
        }
      }
    }
  }
  return contents;
}

// Initialize the mock when this module is imported
initializeLocalStorageMock();
