import type {
  ActiveMission as ContractActiveMission,
  Condition as ContractCondition,
  Dashboard as ContractDashboard,
  DashboardHealthCheckRef as ContractDashboardHealthCheckRef,
  HealthCheck as ContractHealthCheck,
  HealthCheckGroup as ContractHealthCheckGroup,
  HealthRule as ContractHealthRule,
  Mission as ContractMission,
  Publisher as ContractPublisher,
  Sensor as ContractSensor,
  Server as ContractServer,
  SetActiveMissionRequest as ContractSetActiveMissionRequest,
  UpdateActiveMissionStateRequest as ContractUpdateActiveMissionStateRequest,
} from "@odyssey/contracts/schemas";
import type { ActiveMission, SetActiveMissionRequest, UpdateStateRequest } from "../active-mission/index.js";
import type { Condition, HealthCheck, HealthCheckGroup, HealthRule } from "../health/index.js";
import type { Dashboard, DashboardHealthCheckRef, Mission, Publisher, Sensor, Server } from "../missions/index.js";

type AssertAssignable<Actual extends Expected, Expected> = true;

type _ActiveMissionMatchesContract = AssertAssignable<ActiveMission, ContractActiveMission>;
type _SetActiveMissionRequestMatchesContract = AssertAssignable<
  SetActiveMissionRequest,
  ContractSetActiveMissionRequest
>;
type _UpdateStateRequestMatchesContract = AssertAssignable<UpdateStateRequest, ContractUpdateActiveMissionStateRequest>;

type _ConditionMatchesContract = AssertAssignable<Condition, ContractCondition>;
type _HealthRuleMatchesContract = AssertAssignable<HealthRule, ContractHealthRule>;
type _HealthCheckMatchesContract = AssertAssignable<HealthCheck, ContractHealthCheck>;
type _HealthCheckGroupMatchesContract = AssertAssignable<HealthCheckGroup, ContractHealthCheckGroup>;

type _SensorMatchesContract = AssertAssignable<Sensor, ContractSensor>;
type _PublisherMatchesContract = AssertAssignable<Publisher, ContractPublisher>;
type _ServerMatchesContract = AssertAssignable<Server, ContractServer>;
type _DashboardHealthCheckRefMatchesContract = AssertAssignable<
  DashboardHealthCheckRef,
  ContractDashboardHealthCheckRef
>;
type _DashboardMatchesContract = AssertAssignable<Dashboard, ContractDashboard>;
type _MissionMatchesContract = AssertAssignable<Mission, ContractMission>;
