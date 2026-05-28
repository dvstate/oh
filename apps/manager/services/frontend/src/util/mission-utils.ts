/**
 * Utility functions for mission management
 */

/**
 * Generate a mission ID from a mission name
 * - Converts to lowercase
 * - Removes invalid characters (keeps only alphanumeric, hyphens, underscores)
 * - Replaces spaces with underscores
 * - Removes multiple consecutive underscores
 * - Removes leading/trailing underscores
 */
export const generateMissionId = (name: string): string => {
  if (!name || typeof name !== "string") {
    return "";
  }

  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, "") // Remove invalid characters
    .replace(/\s+/g, "_") // Replace spaces with underscores
    .replace(/_{2,}/g, "_") // Replace multiple underscores with single
    .replace(/^_|_$/g, ""); // Remove leading/trailing underscores
};

/**
 * Validate a mission name
 */
export const validateMissionName = (name: string): string | null => {
  if (!name || typeof name !== "string") {
    return "Mission name is required";
  }

  const trimmed = name.trim();
  if (trimmed.length === 0) {
    return "Mission name cannot be empty";
  }

  if (trimmed.length < 2) {
    return "Mission name must be at least 2 characters long";
  }

  if (trimmed.length > 100) {
    return "Mission name must be less than 100 characters";
  }

  return null;
};

/**
 * Validate a mission ID
 */
export const validateMissionId = (id: string): string | null => {
  if (!id || typeof id !== "string") {
    return "Mission ID is required";
  }

  if (id.length === 0) {
    return "Mission ID cannot be empty";
  }

  if (id.length < 2) {
    return "Mission ID must be at least 2 characters long";
  }

  if (id.length > 50) {
    return "Mission ID must be less than 50 characters";
  }

  // Check for valid characters
  if (!/^[a-z0-9_-]+$/.test(id)) {
    return "Mission ID can only contain lowercase letters, numbers, hyphens, and underscores";
  }

  // Check for leading/trailing underscores or hyphens
  if (/^[_-]|[_-]$/.test(id)) {
    return "Mission ID cannot start or end with underscores or hyphens";
  }

  return null;
};
