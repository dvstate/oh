import type { HealthCheckGroup } from "../types";

/**
 * Generates a hierarchical display name for a health check group with proper indentation
 * for use in dropdown menus and other UI components.
 *
 * @param group - The health check group to generate the display name for
 * @param allGroups - Array of all health check groups to traverse the hierarchy
 * @returns A string with non-breaking spaces for indentation showing the group's position in the hierarchy
 */
export function getHierarchicalDisplayName(group: HealthCheckGroup, allGroups: HealthCheckGroup[]): string {
  const path: string[] = [];
  let currentGroup: HealthCheckGroup | undefined = group;

  // Build path from current group to root
  while (currentGroup) {
    path.unshift(currentGroup.name);
    currentGroup = allGroups.find((g) => g.id === currentGroup?.parentId);
  }

  // Create hierarchical display with non-breaking spaces (preserved in HTML)
  // All groups are shifted right by one level (4 non-breaking spaces base + 4 per level)
  const baseIndent = "\u00A0\u00A0\u00A0\u00A0"; // 4 non-breaking spaces for base level
  const levelIndent = "\u00A0\u00A0\u00A0\u00A0".repeat(path.length - 1); // 4 non-breaking spaces per additional level
  return `${baseIndent}${levelIndent}${group.name}`;
}
