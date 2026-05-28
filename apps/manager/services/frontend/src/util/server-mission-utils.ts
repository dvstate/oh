import type { Mission } from "../types";
import type { ServerMission } from "../../../../shared/schemas/active-mission/server-mission.schema";

/**
 * Creates a ServerMission from a full Mission by extracting only the data
 * relevant to a specific server. This filters out data for other servers
 * and dashboards, sending only what the target server needs.
 *
 * @param mission - The full mission configuration
 * @param serverId - The ID of the target server
 * @returns ServerMission containing only server-specific data
 * @throws Error if the server ID is not found in the mission
 */
export function createServerMission(mission: Mission, serverId: string): ServerMission {
  const targetServer = mission.servers.find((server) => server.id === serverId);

  if (!targetServer) {
    throw new Error(`Server with ID '${serverId}' not found in mission`);
  }

  return {
    id: mission.id,
    name: mission.name,
    description: mission.description,
    updated_at: mission.updated_at,
    healthChecks: targetServer.healthChecks,
    publishers: targetServer.publishers,
  };
}
