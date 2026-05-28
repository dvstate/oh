import React from "react";
import type { Mission } from "../../../../types";
import { FormSection, EmptyState } from "../../../ui";
import MissionHealthCheckRepository from "../health-checks/MissionHealthCheckRepository";

interface HealthChecksSectionProps {
  mission: Mission;
  onMissionChange: (updatedMission: Mission) => void;
}

const HealthChecksSection: React.FC<HealthChecksSectionProps> = ({ mission, onMissionChange }) => {
  const handleServerChange = (serverIndex: number, updatedServer: any) => {
    const updatedServers = [...mission.servers];
    updatedServers[serverIndex] = updatedServer;
    const updatedMission = {
      ...mission,
      servers: updatedServers,
    };
    onMissionChange(updatedMission);
  };

  if (mission.servers.length === 0) {
    return (
      <div className="space-y-6">
        <FormSection
          title="Health Checks"
          description="Configure health checks and monitoring rules for your Odyssey Health Servers"
        >
          <EmptyState
            icon={
              <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1}
                  d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            }
            title="No servers configured"
            description="You need to configure servers first before adding health checks. Go to the Servers section to add your first server."
          />
        </FormSection>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <FormSection
        title="Health Checks"
        description="Configure health checks and monitoring rules for your Odyssey Health Servers. Health checks are assigned to specific servers and can be organized into groups."
      >
        <div className="space-y-6">
          {mission.servers.map((server, serverIndex) => (
            <div
              key={serverIndex}
              className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6"
            >
              <div className="mb-6">
                <h3 className="text-lg font-medium text-gray-900 dark:text-white">
                  {server.name || `Server ${serverIndex + 1}`}
                </h3>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {server.url}:{server.port}
                </p>
              </div>

              <MissionHealthCheckRepository
                server={server}
                serverIndex={serverIndex}
                onServerChange={handleServerChange}
              />
            </div>
          ))}
        </div>
      </FormSection>
    </div>
  );
};

export default HealthChecksSection;
