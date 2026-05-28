import React, { useState, useEffect } from "react";
import type { Mission } from "../../types";
import type { MissionEditorSection } from "./MissionEditorLayout";
import GeneralSection from "./editor/sections/GeneralSection";
import ServersSection from "./editor/sections/ServersSection";
import PublishersSection from "./editor/sections/PublishersSection";
import HealthChecksSection from "./editor/sections/HealthChecksSection";
import DashboardsSection from "./editor/sections/DashboardsSection";
import ValidationSection from "./editor/sections/ValidationSection";

interface MissionEditorContentProps {
  mission: Mission;
  activeSection: MissionEditorSection;
  onMissionChange: (mission: Mission) => void;
}

const MissionEditorContent: React.FC<MissionEditorContentProps> = ({ mission, activeSection, onMissionChange }) => {
  // Local state for form fields to ensure proper controlled component behavior
  const [localMission, setLocalMission] = useState<Mission>(mission);

  // Update local state when mission prop changes
  useEffect(() => {
    setLocalMission(mission);
  }, [mission]);

  const handleMissionChange = (mission: Mission) => {
    setLocalMission(mission);
    onMissionChange(mission);
  };

  const renderContent = () => {
    switch (activeSection) {
      case "general":
        return <GeneralSection mission={localMission} onMissionChange={handleMissionChange} />;
      case "servers":
        return <ServersSection mission={localMission} onMissionChange={handleMissionChange} />;
      case "publishers":
        return <PublishersSection mission={localMission} onMissionChange={handleMissionChange} />;
      case "health-checks":
        return <HealthChecksSection mission={localMission} onMissionChange={handleMissionChange} />;
      case "dashboards":
        return <DashboardsSection mission={localMission} onMissionChange={handleMissionChange} />;
      case "validation":
        return <ValidationSection mission={localMission} onMissionChange={handleMissionChange} />;
      default:
        return <GeneralSection mission={localMission} onMissionChange={handleMissionChange} />;
    }
  };

  return <div className="max-w-4xl">{renderContent()}</div>;
};

export default MissionEditorContent;
