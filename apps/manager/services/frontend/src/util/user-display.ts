import type { UserInfo } from "../types/auth";
import { getUserGroupDisplayName, getUserGroupColor } from "../types/auth";

/**
 * Get the full display name for a user with fallback logic
 * @param user - The user object
 * @returns The display name (full name or username as fallback)
 */
export function getUserDisplayName(user: UserInfo | null): string {
  if (!user) return "Unknown User";

  const firstName = user.first_name?.trim();
  const lastName = user.last_name?.trim();

  // If both names exist, return "First Last"
  if (firstName && lastName) {
    return `${firstName} ${lastName}`;
  }

  // If only first name exists, return "First"
  if (firstName) {
    return firstName;
  }

  // If only last name exists, return "Last"
  if (lastName) {
    return lastName;
  }

  // Fallback to username
  return user.username;
}

/**
 * Get a short display name for a user (optimized for welcome messages)
 * @param user - The user object
 * @returns The short display name (first name, last name, or username as fallback)
 */
export function getUserShortDisplayName(user: UserInfo): string {
  if (!user) return "Unknown User";

  const firstName = user.first_name?.trim();
  const lastName = user.last_name?.trim();

  // Prefer first name for personal greeting
  if (firstName) {
    return firstName;
  }

  // If only last name exists, use it
  if (lastName) {
    return lastName;
  }

  // Fallback to username
  return user.username;
}

/**
 * Get the full display name with user group badge
 * @param user - The user object
 * @returns The display name with user group information
 */
export function getUserDisplayNameWithGroup(user: UserInfo): string {
  const displayName = getUserDisplayName(user);
  const groupName = getUserGroupDisplayName(user.userGroup);
  return `${displayName} (${groupName})`;
}

/**
 * Get user initials for avatar display
 * @param user - The user object
 * @returns User initials (up to 2 characters)
 */
export function getUserInitials(user: UserInfo): string {
  if (!user) return "?";

  const firstName = user.first_name?.trim();
  const lastName = user.last_name?.trim();

  if (firstName && lastName) {
    return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
  }

  if (firstName) {
    return firstName.charAt(0).toUpperCase();
  }

  if (lastName) {
    return lastName.charAt(0).toUpperCase();
  }

  // Fallback to first character of username
  return user.username.charAt(0).toUpperCase();
}

/**
 * Get user group badge HTML classes
 * @param user - The user object
 * @returns CSS classes for user group badge
 */
export function getUserGroupBadgeClasses(user: UserInfo): string {
  const baseClasses = "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium";
  const groupClasses = getUserGroupColor(user.userGroup);
  return `${baseClasses} ${groupClasses}`;
}
