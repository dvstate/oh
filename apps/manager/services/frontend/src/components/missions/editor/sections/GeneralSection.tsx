import React, { useState, useEffect } from "react";
import type { Mission } from "../../../../types";
import { FormSection, FormField } from "../../../ui";

interface GeneralSectionProps {
  mission: Mission;
  onMissionChange: (updatedMission: Mission) => void;
}

const GeneralSection: React.FC<GeneralSectionProps> = ({ mission, onMissionChange }) => {
  // Local state for controlled inputs
  const [localMission, setLocalMission] = useState<Mission>(mission);

  // Update local state when mission prop changes
  useEffect(() => {
    setLocalMission(mission);
  }, [mission]);

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const updatedMission = {
      ...localMission,
      name: e.target.value,
    };
    setLocalMission(updatedMission);
    onMissionChange(updatedMission);
  };

  const handleDescriptionChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const updatedMission = {
      ...localMission,
      description: e.target.value,
    };
    setLocalMission(updatedMission);
    onMissionChange(updatedMission);
  };

  return (
    <div className="space-y-6">
      <FormSection title="General Settings" description="Configure the basic information for this mission">
        <div className="grid grid-cols-1 gap-6">
          <FormField label="Mission Name" required>
            <input
              type="text"
              id="missionName"
              value={localMission.name}
              onChange={handleNameChange}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
              placeholder="Enter mission name"
            />
          </FormField>

          <FormField label="Description" description="Optional description to help identify this mission">
            <textarea
              id="missionDescription"
              rows={3}
              value={localMission.description || ""}
              onChange={handleDescriptionChange}
              placeholder="Enter a description for this mission..."
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
            />
          </FormField>

          <FormField label="Mission ID" description="Mission ID cannot be changed after creation">
            <div className="px-3 py-2 bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md">
              <code className="text-sm text-gray-600 dark:text-gray-400">{mission.id}</code>
            </div>
          </FormField>
        </div>
      </FormSection>
    </div>
  );
};

export default GeneralSection;
