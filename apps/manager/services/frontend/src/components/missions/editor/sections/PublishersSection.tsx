import React from "react";
import type { Mission, Publisher } from "../../../../types";
import { FormSection, EmptyState } from "../../../ui";
import PublisherListEditor from "../publishers/PublisherListEditor";
import logger from "../../../../lib/logger";

interface PublishersSectionProps {
  mission: Mission;
  onMissionChange: (mission: Mission) => void;
}

const PublishersSection: React.FC<PublishersSectionProps> = ({ mission, onMissionChange }) => {
  const handlePublisherListEditorChange = (publishers: Publisher[], serverIndex?: number) => {
    logger.debug("PublishersSection received updated publishers for serverIndex:", {
      serverIndex,
      publisherCount: publishers.length,
    });
    if (serverIndex === undefined) return;
    const updatedServers = [...mission.servers];
    updatedServers[serverIndex] = {
      ...updatedServers[serverIndex],
      publishers: publishers,
    };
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
          title="Data Publishers"
          description="Configure data publishers that will send information to your Odyssey Health Servers"
        >
          <EmptyState
            icon={
              <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1}
                  d="M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2m-2-4h.01M17 16h.01"
                />
              </svg>
            }
            title="No servers configured"
            description="You need to configure servers first before adding publishers. Go to the Servers section to add your first server."
          />
        </FormSection>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <FormSection
        title="Data Publishers"
        description="Configure data publishers that will send information to your Odyssey Health Servers. Publishers are assigned to specific servers and define the data being published."
      >
        <div className="space-y-6">
          {mission.servers.map((server, serverIndex) => (
            <div
              key={serverIndex}
              className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6"
            >
              <div className="mb-4">
                <h3 className="text-lg font-medium text-gray-900 dark:text-white">
                  {server.name || `Server ${serverIndex + 1}`}
                </h3>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {server.url}:{server.port}
                </p>
              </div>

              <PublisherListEditor
                publishers={server.publishers}
                serverIndex={serverIndex}
                onChange={handlePublisherListEditorChange}
              />
            </div>
          ))}
        </div>
      </FormSection>
    </div>
  );
};

export default PublishersSection;
