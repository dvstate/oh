import React, { useEffect, useState } from "react";
import MissionsList from "./MissionsList";
import MissionEditorLayout from "./MissionEditorLayout";

const MissionPageWrapper: React.FC = () => {
  const [missionId, setMissionId] = useState<string | null>(null);

  // Get mission ID from URL query parameters
  const getMissionIdFromUrl = (): string | null => {
    if (typeof window === "undefined") return null;
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get("id");
  };

  // Update mission ID when URL changes
  useEffect(() => {
    const id = getMissionIdFromUrl();
    setMissionId(id);

    // Listen for URL changes (back/forward navigation)
    const handlePopState = () => {
      const newId = getMissionIdFromUrl();
      setMissionId(newId);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // If we have a mission ID, show the editor
  if (missionId) {
    return <MissionEditorLayout />;
  }

  // Otherwise, show the missions list
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <MissionsList />
      </div>
    </div>
  );
};

export default MissionPageWrapper;
