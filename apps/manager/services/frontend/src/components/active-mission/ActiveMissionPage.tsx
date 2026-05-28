import React, { useEffect } from "react";
import { useStore } from "@nanostores/react";
import { missionState, missionActions } from "../../stores/missions";
import ActiveMissionContent from "./ActiveMissionContent";

interface ActiveMissionPageProps {
  className?: string;
}

const ActiveMissionPage: React.FC<ActiveMissionPageProps> = ({ className = "" }) => {
  const { missions, activeMission, isLoading, error } = useStore(missionState);

  // Initialize missions on component mount
  useEffect(() => {
    if (missions.length === 0 && !isLoading) {
      missionActions.init();
    }
  }, [missions.length, isLoading]);

  return (
    <div className={`min-h-screen bg-gray-50 dark:bg-gray-900 ${className}`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header Section */}
        <ActiveMissionContent activeMission={activeMission} isLoading={isLoading} />
      </div>
    </div>
  );
};

export default ActiveMissionPage;
