import React, { useState } from "react";
import { FiChevronDown, FiTarget, FiCheck } from "react-icons/fi";
import { missionActions } from "../../stores/missions";
import type { Mission } from "../../types";
import logger from "../../lib/logger";

interface MissionSelectorProps {
  missions: Mission[];
  isLoading: boolean;
}

const MissionSelector: React.FC<MissionSelectorProps> = ({ missions, isLoading }) => {
  const [selectedMissionId, setSelectedMissionId] = useState<string>("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isActivating, setIsActivating] = useState(false);

  const handleMissionSelect = (missionId: string) => {
    setSelectedMissionId(missionId);
    setIsDropdownOpen(false);
  };

  const handleActivateMission = async () => {
    if (!selectedMissionId) return;

    const selectedMission = missions.find((m) => m.id === selectedMissionId);
    if (!selectedMission) return;

    try {
      setIsActivating(true);
      missionActions.setActiveMission(selectedMission);
    } catch (error) {
      logger.error("Failed to activate mission", error instanceof Error ? error : new Error(String(error)));
    } finally {
      setIsActivating(false);
    }
  };

  const selectedMission = missions.find((m) => m.id === selectedMissionId);

  if (missions.length === 0) {
    return (
      <div className="text-center py-8">
        <FiTarget className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <p className="text-gray-500 dark:text-gray-400 mb-4">
          No missions found. Create your first mission to get started.
        </p>
        <a
          href="/missions"
          className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md font-medium focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
        >
          <FiTarget className="mr-2 h-4 w-4" />
          Create Mission
        </a>
      </div>
    );
  }

  return (
    <div className="max-w-md">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Select a Mission to Activate</h2>

      <div className="space-y-4">
        {/* Mission Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            className="relative w-full bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md pl-3 pr-10 py-2 text-left cursor-pointer focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
            disabled={isLoading}
          >
            <span className="block truncate">{selectedMission ? selectedMission.name : "Choose a mission..."}</span>
            <span className="absolute inset-y-0 right-0 flex items-center pr-2 pointer-events-none">
              <FiChevronDown className="h-5 w-5 text-gray-400" />
            </span>
          </button>

          {isDropdownOpen && (
            <div className="absolute z-10 mt-1 w-full bg-white dark:bg-gray-700 shadow-lg max-h-60 rounded-md py-1 text-base ring-1 ring-black ring-opacity-5 overflow-auto focus:outline-none">
              {missions.map((mission) => (
                <button
                  key={mission.id}
                  onClick={() => handleMissionSelect(mission.id)}
                  className="w-full text-left px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-600 focus:outline-none focus:bg-gray-100 dark:focus:bg-gray-600"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-900 dark:text-white">{mission.name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">ID: {mission.id}</p>
                    </div>
                    {selectedMissionId === mission.id && (
                      <FiCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Selected Mission Info */}
        {selectedMission && (
          <div className="bg-gray-50 dark:bg-gray-900/50 rounded-lg p-4">
            <h3 className="text-sm font-medium text-gray-900 dark:text-white mb-2">{selectedMission.name}</h3>
            {selectedMission.description && (
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">{selectedMission.description}</p>
            )}
            <div className="flex items-center space-x-4 text-xs text-gray-500 dark:text-gray-400">
              <span>Servers: {selectedMission.servers?.length || 0}</span>
              <span>Dashboards: {selectedMission.dashboards?.length || 0}</span>
            </div>
          </div>
        )}

        {/* Activate Button */}
        <button
          onClick={handleActivateMission}
          disabled={!selectedMissionId || isActivating}
          className="w-full inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isActivating ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
              Activating...
            </>
          ) : (
            <>
              <FiTarget className="mr-2 h-4 w-4" />
              Activate Mission
            </>
          )}
        </button>
      </div>
    </div>
  );
};

export default MissionSelector;
