/**
 * Utility functions for generating unique IDs in the Mission Editor
 */

/**
 * Convert a name to a valid lowercase ID format
 * - Converts to lowercase
 * - Replaces whitespace with underscores
 * - Removes invalid characters (keeps only a-z, 0-9, _, -)
 * - Collapses multiple underscores
 * - Removes leading/trailing underscores
 */
function nameToId(name: string): string {
  if (!name || typeof name !== "string") {
    return "";
  }

  return name
    .toLowerCase()
    .replace(/\s+/g, "_") // Replace whitespace with underscores
    .replace(/[^a-z0-9_-]/g, "") // Remove invalid characters
    .replace(/_{2,}/g, "_") // Collapse multiple underscores
    .replace(/^_+|_+$/g, ""); // Remove leading/trailing underscores
}

/**
 * Ensure the ID is unique among existing IDs by appending a number if needed
 */
function ensureUniqueId(baseId: string, existingIds: string[]): string {
  if (!existingIds.includes(baseId)) {
    return baseId;
  }

  let counter = 2;
  let uniqueId = `${baseId}_${counter}`;
  while (existingIds.includes(uniqueId)) {
    counter++;
    uniqueId = `${baseId}_${counter}`;
  }
  return uniqueId;
}

/**
 * Generate a unique ID from a name, ensuring it doesn't conflict with existing IDs
 * Falls back to generic naming if the name produces an empty or invalid ID
 */
export function generateIdFromName(name: string, existingIds: string[] = [], fallbackPrefix: string = "item"): string {
  let baseId = nameToId(name);

  // If name produces empty ID, use fallback with counter
  if (!baseId) {
    baseId = fallbackPrefix;
    let counter = 1;
    let fallbackId = `${baseId}_${counter}`;
    while (existingIds.includes(fallbackId)) {
      counter++;
      fallbackId = `${baseId}_${counter}`;
    }
    return fallbackId;
  }

  // Truncate very long IDs to reasonable length
  if (baseId.length > 50) {
    baseId = baseId.substring(0, 50).replace(/_+$/, "");
  }

  return ensureUniqueId(baseId, existingIds);
}

/**
 * Specific ID generators for different types
 */

export function generateServerId(serverName: string, existingIds: string[] = []): string {
  return generateIdFromName(serverName, existingIds, "server");
}

export function generatePublisherId(publisherName: string, existingIds: string[] = []): string {
  return generateIdFromName(publisherName, existingIds, "publisher");
}

export function generateDashboardId(dashboardName: string, existingIds: string[] = []): string {
  return generateIdFromName(dashboardName, existingIds, "dashboard");
}

export function generateHealthCheckId(healthCheckName: string, existingIds: string[] = []): string {
  return generateIdFromName(healthCheckName, existingIds, "healthcheck");
}

/**
 * Validation function for user-entered IDs (mixed case allowed)
 * Used for Sensors, Fields, and Tags
 */
export function validateMixedCaseId(id: string): { isValid: boolean; error?: string } {
  if (!id || typeof id !== "string") {
    return { isValid: false, error: "ID is required" };
  }

  if (id.length === 0) {
    return { isValid: false, error: "ID cannot be empty" };
  }

  if (id.length > 100) {
    return { isValid: false, error: "ID must be 100 characters or less" };
  }

  // Check mixed case ID pattern: letters, numbers, underscores, hyphens
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
    return { isValid: false, error: "ID must contain only letters, numbers, underscores, and hyphens" };
  }

  return { isValid: true };
}

/**
 * Check if an ID is unique within a collection
 */
export function isIdUnique(id: string, existingIds: string[]): boolean {
  return !existingIds.includes(id);
}

/**
 * Get all existing IDs from a collection of objects with id property
 */
export function extractExistingIds<T extends { id: string }>(items: T[]): string[] {
  return items.map((item) => item.id);
}
