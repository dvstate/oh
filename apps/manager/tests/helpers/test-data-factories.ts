/**
 * Test data factories for generating consistent test data
 * Provides builders for all major backend types with sensible defaults
 */

import {
  User,
  UserGroupSchema,
  Mission,
  Server,
  Publisher,
  Sensor,
  Field,
  Tag,
  FieldTypeSchema,
  Dashboard,
  HealthCheck,
  HealthStatusSchema,
  RuleStatusSchema,
  ConditionOperatorSchema,
  RuleEvaluationSchema,
  Condition,
  HealthRule,
  HealthCheckGroup,
  ActiveMission,
  SetActiveMissionRequest,
  ActiveMissionResponse,
} from "@odyssey/shared";

/**
 * Generate unique ID with timestamp
 */
function generateId(prefix: string = "test"): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Create test User data
 */
export function createTestUserData(overrides: Partial<User> = {}): Omit<User, "password"> & { password: string } {
  return {
    username: generateId("user"),
    password: "testpassword123",
    first_name: "Test",
    last_name: "User",
    user_group: UserGroupSchema.enum.ReadOnlyUser,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    last_login: null,
    ...overrides,
  };
}

/**
 * Create test Tag definition
 */
export function createTestTagData(overrides: Partial<Tag> = {}): Tag {
  return {
    id: generateId("environment"),
    name: "Environment",
    description: "Environment Tag Description",
    values: ["test", "staging", "production"],
    ...overrides,
  };
}

/**
 * Create test Field data
 */
export function createTestFieldData(overrides: Partial<Field> = {}): Field {
  return {
    id: generateId("field"),
    name: "Test Field",
    type: "FLOAT",
    description: "A test field for integration testing",
    ...overrides,
  };
}

/**
 * Create test Sensor data
 */
export function createTestSensorData(overrides: Partial<Sensor> = {}): Sensor {
  return {
    id: generateId("sensor"),
    name: "Test Sensor",
    description: "A test sensor for integration testing",
    fields: [createTestFieldData()],
    tags: [createTestTagData()],
    ...overrides,
  };
}

/**
 * Create test Publisher data
 */
export function createTestPublisherData(overrides: Partial<Publisher> = {}): Publisher {
  return {
    id: generateId("publisher"),
    name: "Test Publisher",
    sensors: [createTestSensorData()],
    ...overrides,
  };
}

/**
 * Create test Server data
 */
export function createTestServerData(overrides: Partial<Server> = {}): Server {
  return {
    id: generateId("server"),
    name: "Test Server",
    url: "http://localhost",
    port: 8080,
    publishers: [createTestPublisherData()],
    healthChecks: [createTestHealthCheckData()],
    ...overrides,
  };
}

/**
 * Create test Mission data
 */
export function createTestMissionData(overrides: Partial<Mission> = {}): Mission {
  const server = createTestServerData();
  const dashboard = createTestDashboardData({
    healthCheckIds: server.healthChecks.map((healthCheck) => ({
      serverId: server.id,
      healthCheckId: healthCheck.id,
    })),
  });

  return {
    id: generateId("mission"),
    name: "Test Mission",
    description: "A test mission for integration testing",
    servers: [server],
    dashboards: [dashboard],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

/**
 * Create test Dashboard data
 */
export function createTestDashboardData(overrides: Partial<Dashboard> = {}): Dashboard {
  return {
    id: generateId("dashboard"),
    name: "Test Dashboard",
    description: "A test dashboard for integration testing",
    healthCheckIds: [{ serverId: "test-server", healthCheckId: generateId("healthcheck") }],
    ...overrides,
  };
}

/**
 * Create test Condition data
 */
export function createTestConditionData(overrides: Partial<Condition> = {}): Condition {
  return {
    sensorId: generateId("sensor"),
    fieldId: generateId("field"),
    tagValues: { environment: "test" },
    operator: "GreaterThan",
    value: 100,
    ...overrides,
  };
}

/**
 * Create test HealthRule data
 */
export function createTestHealthRuleData(overrides: Partial<HealthRule> = {}): HealthRule {
  return {
    conditions: [createTestConditionData()],
    conditionLogic: "AND",
    status: "HEALTHY",
    ...overrides,
  };
}

/**
 * Create test HealthCheck data
 */
export function createTestHealthCheckData(overrides: Partial<HealthCheck> = {}): HealthCheck {
  return {
    id: generateId("healthcheck"),
    prettyName: "Test Health Check",
    prettyDesc: "A test health check for integration testing",
    defaultStatus: "UNKNOWN",
    rules: [createTestHealthRuleData()],
    ruleEvaluation: "WORST",
    ...overrides,
  };
}

/**
 * Create test HealthCheckGroup data
 */
export function createTestHealthCheckGroupData(overrides: Partial<HealthCheckGroup> = {}): HealthCheckGroup {
  return {
    id: generateId("group"),
    name: "Test Health Check Group",
    description: "A test health check group for integration testing",
    parentId: null,
    childIds: [],
    healthCheckIds: [generateId("healthcheck")],
    order: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    isVirtual: false,
    ...overrides,
  };
}

/**
 * Create test ActiveMission data
 */
export function createTestActiveMissionData(overrides: Partial<ActiveMission> = {}): ActiveMission {
  return {
    missionId: generateId("mission"),
    activatedAt: new Date().toISOString(),
    ...overrides,
  };
}

/**
 * Create test SetActiveMissionRequest data
 */
export function createTestSetActiveMissionRequestData(
  overrides: Partial<SetActiveMissionRequest> = {},
): SetActiveMissionRequest {
  return {
    missionId: generateId("mission"),
    ...overrides,
  };
}

/**
 * Create test ActiveMissionResponse data
 */
export function createTestActiveMissionResponseData(
  overrides: Partial<ActiveMissionResponse> = {},
): ActiveMissionResponse {
  return {
    success: true,
    activeMission: createTestActiveMissionData(),
    activatedAt: new Date().toISOString(),
    message: "Mission activated successfully",
    ...overrides,
  };
}

/**
 * Create minimal test data (useful for required fields only)
 */
export const MinimalTestData = {
  user: (): Omit<User, "password"> & { password: string } => ({
    username: generateId("user"),
    password: "testpass123",
    user_group: UserGroupSchema.enum.ReadOnlyUser,
  }),

  mission: (): Mission => {
    const server = MinimalTestData.server();
    const dashboard = MinimalTestData.dashboard();
    dashboard.healthCheckIds = server.healthChecks.map((healthCheck) => ({
      serverId: server.id,
      healthCheckId: healthCheck.id,
    }));

    return {
      id: generateId("mission"),
      name: "Minimal Test Mission",
      servers: [server],
      dashboards: [dashboard],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  },

  server: (): Server => ({
    id: generateId("server"),
    name: "Minimal Test Server",
    url: "http://localhost",
    port: 8080,
    publishers: [MinimalTestData.publisher()],
    healthChecks: [MinimalTestData.healthCheck()],
  }),

  publisher: (): Publisher => ({
    id: generateId("publisher"),
    name: "Minimal Test Publisher",
    sensors: [MinimalTestData.sensor()],
  }),

  sensor: (): Sensor => ({
    id: generateId("sensor"),
    name: "Minimal Test Sensor",
    fields: [MinimalTestData.field()],
    tags: [MinimalTestData.tag()],
  }),

  field: (): Field => ({
    id: generateId("field"),
    name: "Minimal Test Field",
    type: FieldTypeSchema.enum.FLOAT,
  }),

  tag: (): Tag => ({
    id: "test",
    values: ["value1", "value2", "value3"],
  }),

  healthCheck: (): HealthCheck => ({
    id: generateId("healthcheck"),
    prettyName: "Minimal Test Health Check",
    prettyDesc: "Minimal description",
    defaultStatus: "UNKNOWN",
    rules: [
      {
        conditions: [{ sensorId: "s1", fieldId: "f1", operator: "EqualTo", value: true }],
        conditionLogic: "AND",
        status: "HEALTHY",
      },
    ],
    ruleEvaluation: "WORST",
  }),

  healthCheckGroup: (): HealthCheckGroup => ({
    id: generateId("group"),
    name: "Minimal Test Group",
    childIds: [],
    healthCheckIds: [],
  }),

  dashboard: (): Dashboard => ({
    id: "test",
    name: "Minimal Test Dashboard",
    description: "A minimal test dashboard",
    healthCheckIds: [{ serverId: "test-server", healthCheckId: MinimalTestData.healthCheck().id }],
  }),

  activeMission: (): ActiveMission => ({
    missionId: generateId("mission"),
    activatedAt: new Date().toISOString(),
  }),

  setActiveMissionRequest: (): SetActiveMissionRequest => ({
    missionId: generateId("mission"),
  }),

  activeMissionResponse: (): ActiveMissionResponse => ({
    success: true,
    activeMission: MinimalTestData.activeMission(),
    activatedAt: new Date().toISOString(),
    message: "Mission activated successfully",
  }),
};

/**
 * Create arrays of test data
 */
export const TestDataArrays = {
  users: (count: number = 3): (Omit<User, "password"> & { password: string })[] =>
    Array.from({ length: count }, (_, i) => createTestUserData({ username: `user-${i}-${Date.now()}` })),

  missions: (count: number = 3): Mission[] =>
    Array.from({ length: count }, (_, i) => createTestMissionData({ name: `Mission ${i + 1}` })),

  servers: (count: number = 3): Server[] =>
    Array.from({ length: count }, (_, i) => createTestServerData({ name: `Server ${i + 1}`, port: 8080 + i })),

  publishers: (count: number = 3): Publisher[] =>
    Array.from({ length: count }, (_, i) => createTestPublisherData({ name: `Publisher ${i + 1}` })),

  sensors: (count: number = 3): Sensor[] =>
    Array.from({ length: count }, (_, i) => createTestSensorData({ name: `Sensor ${i + 1}` })),

  fields: (count: number = 3): Field[] =>
    Array.from({ length: count }, (_, i) => createTestFieldData({ name: `Field ${i + 1}` })),

  tags: (count: number = 3): Tag[] =>
    Array.from({ length: count }, (_, i) => createTestTagData({ id: `key${i + 1}`, values: [`value${i + 1}`] })),

  healthChecks: (count: number = 3): HealthCheck[] =>
    Array.from({ length: count }, (_, i) => createTestHealthCheckData({ prettyName: `Health Check ${i + 1}` })),

  healthCheckGroups: (count: number = 3): HealthCheckGroup[] =>
    Array.from({ length: count }, (_, i) => createTestHealthCheckGroupData({ name: `Group ${i + 1}` })),
};

/**
 * Create related test data (with proper relationships)
 */
export const RelatedTestData = {
  completeMission: (): Mission => {
    const serverId = generateId("server");
    const dashboardId = generateId("dashboard");
    const healthCheck = createTestHealthCheckData();
    const server = createTestServerData({
      id: serverId,
      healthChecks: [healthCheck],
    });

    return createTestMissionData({
      servers: [server],
      dashboards: [
        createTestDashboardData({
          id: dashboardId,
          healthCheckIds: [{ serverId, healthCheckId: healthCheck.id }],
        }),
      ],
    });
  },

  publisherWithSensors: (sensorCount: number = 2): Publisher => {
    return createTestPublisherData({
      sensors: TestDataArrays.sensors(sensorCount),
    });
  },

  sensorWithFieldsAndTags: (fieldCount: number = 2, tagCount: number = 2): Sensor => {
    return createTestSensorData({
      fields: TestDataArrays.fields(fieldCount),
      tags: TestDataArrays.tags(tagCount),
    });
  },

  healthCheckGroupHierarchy: (): { parent: HealthCheckGroup; children: HealthCheckGroup[] } => {
    const parentId = generateId("parent-group");
    const childIds = [generateId("child-group-1"), generateId("child-group-2")];

    const parent = createTestHealthCheckGroupData({
      id: parentId,
      name: "Parent Group",
      childIds,
    });

    const children = childIds.map((id, index) =>
      createTestHealthCheckGroupData({
        id,
        name: `Child Group ${index + 1}`,
        parentId,
      }),
    );

    return { parent, children };
  },
};
