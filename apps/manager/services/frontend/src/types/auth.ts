// Authentication-specific types for the Odyssey Health Monitor

// User group types
export type UserGroup = "Admin" | "TrustedUser" | "ReadOnlyUser";

export const USER_GROUPS = {
  ADMIN: "Admin" as const,
  TRUSTED_USER: "TrustedUser" as const,
  READ_ONLY_USER: "ReadOnlyUser" as const,
} as const;

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface RegisterCredentials {
  username: string;
  password: string;
  first_name?: string;
  last_name?: string;
  user_group?: UserGroup;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: UserInfo;
}

export interface UserInfo {
  username: string;
  managerId: string;
  first_name?: string;
  last_name?: string;
  user_group: UserGroup;
  created_at: string;
  last_login: string | null;
}

export interface AuthError {
  message: string;
  code?: string;
  details?: any;
}

export interface AuthState {
  user: UserInfo | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
}

// Admin management types
export interface CreateUserRequest {
  username: string;
  password: string;
  first_name?: string;
  last_name?: string;
  user_group?: UserGroup;
}

export interface UpdateUserGroupRequest {
  user_group: UserGroup;
}

export interface ResetPasswordRequest {
  password: string;
}

export interface AdminApiResponse {
  message: string;
  username?: string;
}

export function getUserGroupDisplayName(userGroup: UserGroup): string {
  switch (userGroup) {
    case USER_GROUPS.ADMIN:
      return "Administrator";
    case USER_GROUPS.TRUSTED_USER:
      return "Trusted User";
    case USER_GROUPS.READ_ONLY_USER:
      return "Read Only User";
    default:
      return "Unknown";
  }
}

export function getUserGroupColor(userGroup: UserGroup): string {
  switch (userGroup) {
    case USER_GROUPS.ADMIN:
      return "text-red-600 bg-red-100 dark:text-red-400 dark:bg-red-900/20";
    case USER_GROUPS.TRUSTED_USER:
      return "text-blue-600 bg-blue-100 dark:text-blue-400 dark:bg-blue-900/20";
    case USER_GROUPS.READ_ONLY_USER:
      return "text-gray-600 bg-gray-100 dark:text-gray-400 dark:bg-gray-900/20";
    default:
      return "text-gray-600 bg-gray-100 dark:text-gray-400 dark:bg-gray-900/20";
  }
}
