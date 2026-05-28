import React from "react";
import type { Mission, OdysseyServer } from "../../../../types";
import { FormSection } from "../../../ui";
import ServerListEditor from "../servers/ServerListEditor";

interface ServersSectionProps {
  mission: Mission;
  onMissionChange: (updatedMission: Mission) => void;
}

const ServersSection: React.FC<ServersSectionProps> = ({ mission, onMissionChange }) => {
  const handleServersChange = (servers: OdysseyServer[]) => {
    const updatedMission = {
      ...mission,
      servers: servers,
    };
    onMissionChange(updatedMission);
  };

  return (
    <div className="space-y-6">
      <FormSection
        title="Odyssey Health Servers"
        description="Configure the Odyssey Health Server instances that this mission may access."
      >
        <ServerListEditor servers={mission.servers} onChange={handleServersChange} />
      </FormSection>
    </div>
  );
};

export default ServersSection;
