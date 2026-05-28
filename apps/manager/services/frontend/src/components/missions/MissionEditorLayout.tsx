import React, { useEffect, useState } from "react";
import { useStore } from "@nanostores/react";
import { missionState, missionActions } from "../../stores/missions";
import { authActions } from "../../stores/auth";
import { MissionService } from "../../lib/mission-service";
import { config } from "../../config";
import type { Mission } from "../../types";
import MissionEditorSidebar from "./MissionEditorSidebar";
import MissionEditorContent from "./MissionEditorContent";
import logger from "../../lib/logger";

export type MissionEditorSection = "general" | "servers" | "publishers" | "health-checks" | "dashboards" | "validation";

const MissionEditorLayout: React.FC = () => {
  const { missions, activeMission, isLoading, error } = useStore(missionState);
  const [activeSection, setActiveSection] = useState<MissionEditorSection>("general");
  const [currentMission, setCurrentMission] = useState<Mission | null>(null);
  const [originalMission, setOriginalMission] = useState<Mission | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Get mission ID from URL query parameters
  const getMissionIdFromUrl = (): string | null => {
    if (typeof window === "undefined") return null;
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get("id");
  };

  // Load mission data
  useEffect(() => {
    const missionId = getMissionIdFromUrl();
    if (!missionId) return;

    // Find mission in store
    const mission = missions.find((m) => m.id === missionId);
    if (mission) {
      // Create deep copy for original mission
      const missionCopy = JSON.parse(JSON.stringify(mission));

      // Update both states together to prevent change detection
      setCurrentMission(missionCopy);
      setOriginalMission(missionCopy);
      // Reset unsaved changes when loading new mission
      setHasUnsavedChanges(false);
      setSaveError(null);
    } else if (!isLoading) {
      // Mission not found, redirect to missions page
      window.location.href = "/missions";
    }
  }, [missions, isLoading]);

  // Initialize missions if not loaded
  useEffect(() => {
    if (missions.length === 0 && !isLoading) {
      missionActions.init();
    }
  }, [missions.length, isLoading]);

  // Handle URL parameters to set initial section
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const sectionParam = urlParams.get("section");

    if (sectionParam) {
      const validSections: MissionEditorSection[] = [
        "general",
        "servers",
        "publishers",
        "health-checks",
        "dashboards",
        "validation",
      ];
      if (validSections.includes(sectionParam as MissionEditorSection)) {
        setActiveSection(sectionParam as MissionEditorSection);
      }
    }
  }, []);

  const handleSectionChange = (section: MissionEditorSection) => {
    setActiveSection(section);

    // Update URL without page reload
    const url = new URL(window.location.href);
    url.searchParams.set("section", section);
    window.history.replaceState({}, "", url.toString());
  };

  const handleDataChange = (updatedMission: Mission) => {
    if (isSaving) return; // Prevent changes while saving

    setCurrentMission(updatedMission);
    setHasUnsavedChanges(true);
    setSaveError(null);
  };

  const handleSave = async () => {
    if (!currentMission || !hasUnsavedChanges) return;

    setIsSaving(true);
    setSaveError(null);

    try {
      // Get auth service instance
      const authService = authActions.getAuthService();

      // Create mission service instance
      const missionService = new MissionService(config.backend.baseUrl, authService);

      // Update mission on backend
      const updatedMission = await missionService.updateMission(currentMission.id, {
        id: currentMission.id,
        name: currentMission.name,
        description: currentMission.description,
        servers: currentMission.servers,
        dashboards: currentMission.dashboards,
      });

      // Update the missions store with the saved mission
      await missionActions.init(); // Refresh missions from backend

      // Update original mission data to reflect saved state
      //setOriginalMission(JSON.parse(JSON.stringify(updatedMission)));
      //setCurrentMission(updatedMission);
      //setHasUnsavedChanges(false);

      logger.success("Mission saved successfully", {
        missionId: updatedMission.id,
        missionName: updatedMission.name,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to save mission";
      setSaveError(errorMessage);
      logger.error("Failed to save mission changes", error instanceof Error ? error : new Error(String(error)));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDiscard = () => {
    if (!originalMission) return;

    // Revert to original mission data
    setCurrentMission(JSON.parse(JSON.stringify(originalMission)));
    setHasUnsavedChanges(false);
    setSaveError(null);
  };

  // Loading state
  if (isLoading || !currentMission) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex items-center justify-center min-h-[400px]">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
              <p className="mt-4 text-gray-600 dark:text-gray-400">Loading mission...</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex items-center justify-center min-h-[400px]">
            <div className="text-center">
              <div className="w-16 h-16 bg-red-100 dark:bg-red-900 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg
                  className="w-8 h-8 text-red-600 dark:text-red-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"
                  />
                </svg>
              </div>
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Error Loading Mission</h2>
              <p className="text-gray-600 dark:text-gray-400 mb-4">{error}</p>
              <button
                onClick={() => (window.location.href = "/missions")}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                Back to Missions
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{currentMission.name}</h1>
              <p className="mt-2 text-gray-600 dark:text-gray-400">
                Configure your mission settings and monitoring parameters.
              </p>
              <div className="mt-1 text-sm text-gray-500 dark:text-gray-500">
                Mission ID:{" "}
                <code className="bg-gray-100 dark:bg-gray-700 px-1 py-0.5 rounded text-xs">{currentMission.id}</code>
              </div>
            </div>
            <div className="flex items-center space-x-3">
              <button
                onClick={() => (window.location.href = "/missions")}
                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md hover:bg-gray-50 dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                Back to Missions
              </button>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="bg-white dark:bg-gray-800 shadow-sm rounded-lg overflow-hidden">
          <div className="flex flex-col lg:flex-row">
            {/* Sidebar */}
            <div className="lg:w-64 lg:flex-shrink-0 border-b lg:border-b-0 lg:border-r border-gray-200 dark:border-gray-700">
              <MissionEditorSidebar activeSection={activeSection} onSectionChange={handleSectionChange} />
            </div>

            {/* Content Area */}
            <div className="flex-1 flex flex-col">
              <div className="flex-1 p-6 lg:p-8">
                <MissionEditorContent
                  key={`${currentMission.id}-${currentMission.updated_at || Date.now()}`}
                  mission={currentMission}
                  activeSection={activeSection}
                  onMissionChange={handleDataChange}
                />
              </div>

              {/* Save Error Display */}
              {saveError && (
                <div className="border-t border-gray-200 dark:border-gray-700 px-6 py-4 bg-red-50 dark:bg-red-900/20">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center text-sm text-red-600 dark:text-red-400">
                      <svg className="w-4 h-4 mr-2" fill="currentColor" viewBox="0 0 20 20">
                        <path
                          fillRule="evenodd"
                          d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                          clipRule="evenodd"
                        />
                      </svg>
                      Save failed: {saveError}
                    </div>
                    <button
                      onClick={() => setSaveError(null)}
                      className="text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300"
                    >
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                        <path
                          fillRule="evenodd"
                          d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                          clipRule="evenodd"
                        />
                      </svg>
                    </button>
                  </div>
                </div>
              )}

              {/* Action Bar */}
              {hasUnsavedChanges && (
                <div className="border-t border-gray-200 dark:border-gray-700 px-6 py-4 bg-gray-50 dark:bg-gray-800">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center text-sm text-amber-600 dark:text-amber-400">
                      <svg className="w-4 h-4 mr-2" fill="currentColor" viewBox="0 0 20 20">
                        <path
                          fillRule="evenodd"
                          d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                          clipRule="evenodd"
                        />
                      </svg>
                      You have unsaved changes
                    </div>
                    <div className="flex space-x-3">
                      <button
                        onClick={handleDiscard}
                        disabled={isSaving}
                        className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-md hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Discard
                      </button>
                      <button
                        onClick={handleSave}
                        disabled={isSaving}
                        className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isSaving ? "Saving..." : "Save Changes"}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MissionEditorLayout;
