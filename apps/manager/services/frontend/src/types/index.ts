// TypeScript type definitions for Odyssey Health

// Import shared types from schemas
import type {
  // Auth types
  User,
  UserGroup,
  LoginCredentials,
  RegisterCredentials,

  // Mission types
  Mission,
  Server,
  Publisher,
  Sensor,
  Field,
  Tag,
  Dashboard,
  FieldType,
  MissionCreateRequest as SharedMissionCreateRequest,
  MissionUpdateRequest as SharedMissionUpdateRequest,

  // Active Mission types
  ServerMission,

  // Health types
  HealthCheck,
  HealthCheckGroup,
  MeasurementType,
  RateUnit,
  ConditionMeasurement,
  HealthCheckType,
  ScoringMethod,
  ScoringRule,
  ScoringCriteria,

  // Common types
  ApiResponse,
  PaginatedResponse,
} from "@odyssey/shared";

// Re-export shared types
export type {
  // Auth types
  User,
  UserGroup,
  LoginCredentials,
  RegisterCredentials,

  // Mission types
  Mission,
  Server,
  Publisher,
  Sensor,
  Field,
  Tag,
  Dashboard,
  FieldType,

  // Active Mission types
  ServerMission,

  // Health types
  HealthCheck,
  HealthCheckGroup,
  MeasurementType,
  RateUnit,
  ConditionMeasurement,
  HealthCheckType,
  ScoringMethod,
  ScoringRule,
  ScoringCriteria,

  // Common types
  ApiResponse,
  PaginatedResponse,
};

// Health monitoring types (frontend-specific)
export type HealthStatus = "healthy" | "warning" | "critical" | "unknown";

export interface HealthData {
  id: string;
  name: string;
  status: HealthStatus;
  message?: string;
  timestamp: string;
  value?: string | number;
  unit?: string;
  children?: HealthData[];
  metadata?: Record<string, any>;
}

export interface HealthServer {
  id: string;
  name: string;
  url: string;
  lastUpdated: string;
  data: HealthData[];
}

// Navigation types (frontend-specific)
export type MenuItemType = "text" | "button" | "separator";

export interface MenuItem {
  id: string;
  type: MenuItemType;
  icon?: string;
  label?: string;
  description?: string;
  url?: string;
  requiresAuth?: boolean;
  requiresAdmin?: boolean;
  children?: MenuItem[];
}

export interface NavigationConfig {
  items: MenuItem[];
}

// Theme types (frontend-specific)
export type Theme = "light" | "dark";

// Component props types (frontend-specific)
export interface BaseComponentProps {
  className?: string;
  children?: React.ReactNode;
}

// Table types (frontend-specific)
export interface TableColumn {
  key: string;
  label: string;
  sortable?: boolean;
  width?: string;
  align?: "left" | "center" | "right";
}

export interface TableRow {
  id: string;
  data: Record<string, any>;
  children?: TableRow[];
  expanded?: boolean;
}

// API error type (frontend-specific)
export interface ApiError {
  message: string;
  code?: string;
  details?: any;
}

// Form types (frontend-specific)
export interface FormField {
  name: string;
  label: string;
  type: "text" | "email" | "password" | "select" | "checkbox" | "textarea";
  required?: boolean;
  placeholder?: string;
  options?: { value: string; label: string }[];
  validation?: any; // Zod schema
}

// State types (frontend-specific)
export interface AppState {
  theme: Theme;
  isLoading: boolean;
  error: string | null;
}

export interface HealthState {
  servers: HealthServer[];
  selectedServer: string | null;
  refreshInterval: number;
  lastRefresh: string | null;
}

export interface NavigationState {
  isMobileMenuOpen: boolean;
  activeMenuItem: string | null;
}

// Mission request types (frontend-specific)
export interface MissionCreateRequest {
  id: string; // Mission ID (1-100 chars, alphanumeric + _ -)
  name: string; // Mission name (1-200 chars)
  description?: string; // Optional mission description
}

export interface MissionUpdateRequest {
  id: string; // Mission ID (required for updates)
  name: string; // Mission name (1-200 chars)
  description?: string; // Optional mission description
  servers: Server[]; // Array of server objects
  dashboards: Dashboard[]; // Array of dashboard objects
}

export interface MissionState {
  missions: Mission[];
  activeMission: Mission | null;
  isLoading: boolean;
  error: string | null;
  isManaging: boolean; // Whether user is in management mode
}

// Settings types (frontend-specific)
export interface SettingsOdysseyServer {
  id: string;
  name: string;
  url: string;
  port: number;
  enabled: boolean;
  lastChecked?: string;
  status?: HealthStatus;
}

export interface GeneralSettings {
  refreshInterval: number;
  autoRefresh: boolean;
}

export interface AppSettings {
  general: GeneralSettings;
  servers: SettingsOdysseyServer[];
  // healthChecks: HealthCheck[]; // ❌ REMOVED - Health Checks now managed by dedicated backend service
  // healthCheckGroups: HealthCheckGroup[]; // ❌ REMOVED - Groups managed separately
}

export interface SettingsState {
  activeSection: string;
  isLoading: boolean;
  hasUnsavedChanges: boolean;
  settings: AppSettings;
}

export type SettingsSection = "general" | "servers" | "health-checks" | "import-export";

// NEW: Request/Response types for Health Check Groups API
export interface CreateHealthCheckGroupRequest {
  name: string;
  parentId?: string;
}

export interface UpdateHealthCheckGroupRequest {
  name?: string;
  parentId?: string;
}

export interface HealthCheckGroupAssignmentRequest {
  groupId: string;
  healthCheckId: string;
}

// NEW: Hierarchy utility types
export interface GroupHierarchyNode {
  group: HealthCheckGroup;
  children: GroupHierarchyNode[];
  depth: number;
}

export interface GroupTreeState {
  groups: HealthCheckGroup[];
  hierarchy: GroupHierarchyNode[];
  expandedGroups: Set<string>;
  isLoading: boolean;
  error: string | null;
}

// Server Administration types (for Odyssey Server bootstrap and management)
export interface ServerConnection {
  id: string;
  name: string;
  baseUrl: string;
  port: number;
  description: string;
  status: "connected" | "disconnected" | "bootstrap" | "error";
  lastConnected?: string;
  bootstrapToken?: string;
  isBootstrapMode?: boolean;
}

export interface ManagerConfig {
  id: string;
  name: string;
  description: string;
  publicKey: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PublisherConfig {
  id: string;
  name: string;
  description: string;
  sensorIds: string[];
  publicKey: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface BootstrapRequest {
  manager: ManagerConfig;
}

export interface ServerAdminState {
  servers: ServerConnection[];
  activeServerId: string | null;
  managers: Record<string, ManagerConfig[]>;
  publishers: Record<string, PublisherConfig[]>;
  isLoading: boolean;
  error: string | null;
}

// Utility types
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

export type Optional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

export type RequiredFields<T, K extends keyof T> = T & Required<Pick<T, K>>;
