import React, { useState, useEffect } from "react";
import { useStore } from "@nanostores/react";
import { FiTarget, FiPlus, FiEdit3, FiTrash2, FiCopy, FiCalendar, FiDownload, FiUpload } from "react-icons/fi";
import { missionState, missionActions } from "../../stores/missions";
import { CreateMissionModal } from "./CreateMissionModal";
import ImportMissionModal from "./ImportMissionModal";
import type { Mission } from "../../types";
import logger from "../../lib/logger";

interface MissionExport {
  exportVersion: string;
  exportDate: string;
  mission: Mission;
}

interface MissionsListProps {
  className?: string;
}

const MissionsList: React.FC<MissionsListProps> = ({ className = "" }) => {
  const { missions, isLoading, error } = useStore(missionState);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);

  // Note: Mission initialization is now handled automatically by the missions store
  // when the user is authenticated, so no manual initialization needed here

  const handleCreateMission = () => {
    setShowCreateModal(true);
  };

  const handleMissionCreated = (missionId: string) => {
    setShowCreateModal(false);
    // Navigate to the mission editor
    window.location.href = `/missions?id=${missionId}`;
  };

  const handleEditMission = (missionId: string) => {
    window.location.href = `/missions?id=${missionId}`;
  };

  const handleDuplicateMission = async (mission: Mission) => {
    try {
      // Create a copy of the mission with a new name
      const copyName = `${mission.name} (Copy)`;

      // Generate a proper ID using the mission service
      const missionService = missionActions.getMissionService();
      const baseId = missionService.generateMissionId(copyName);
      const uniqueId = `${baseId}_${Date.now()}`;

      // First, fetch the complete source mission data to get all configuration
      const sourceMission = await missionService.getMission(mission.id);

      // Create the new mission with basic info
      const newMission = await missionActions.createMission({
        id: uniqueId,
        name: copyName,
        description: sourceMission.description || "",
      });

      // Now update the new mission with all the source mission's configuration
      const duplicatedMission = await missionActions.updateMission(uniqueId, {
        id: uniqueId,
        name: copyName,
        description: sourceMission.description || "",
        servers: sourceMission.servers || [],
        dashboards: sourceMission.dashboards || [],
      });

      // Navigate to the duplicated mission editor
      window.location.href = `/missions?id=${duplicatedMission.id}`;
    } catch (error) {
      logger.error("Failed to duplicate mission", error instanceof Error ? error : new Error(String(error)));
    }
  };

  const handleDeleteMission = async (mission: Mission) => {
    if (!confirm(`Are you sure you want to delete mission "${mission.name}"? This action cannot be undone.`)) {
      return;
    }

    try {
      await missionActions.deleteMission(mission.id);
    } catch (error) {
      logger.error("Failed to delete mission", error instanceof Error ? error : new Error(String(error)));
    }
  };

  const handleExportMission = async (mission: Mission) => {
    try {
      // Fetch complete mission data
      const missionService = missionActions.getMissionService();
      const completeMission = await missionService.getMission(mission.id);

      // Create export data structure
      const exportData: MissionExport = {
        exportVersion: "1.0",
        exportDate: new Date().toISOString(),
        mission: completeMission,
      };

      // Generate and download file
      const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `mission-${mission.id}-${new Date().toISOString().split("T")[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      logger.error("Failed to export mission", error instanceof Error ? error : new Error(String(error)));
    }
  };

  const handleImportMission = () => {
    setShowImportModal(true);
  };

  const handleMissionImported = (missionId: string) => {
    setShowImportModal(false);
    // Navigate to the imported mission editor
    window.location.href = `/missions?id=${missionId}`;
  };

  const formatDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "Unknown";
    }
  };

  const getMissionInitials = (mission: Mission) => {
    const words = mission.name.trim().split(/\s+/);
    if (words.length === 1) {
      return words[0].substring(0, 2).toUpperCase();
    }
    return words
      .slice(0, 2)
      .map((word) => word.charAt(0))
      .join("")
      .toUpperCase();
  };

  if (isLoading) {
    return (
      <div className={`bg-white dark:bg-gray-800 rounded-lg shadow ${className}`}>
        <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
          <div className="animate-pulse">
            <div className="h-6 bg-gray-200 dark:bg-gray-700 rounded w-1/4"></div>
          </div>
        </div>
        <div className="p-6">
          <div className="animate-pulse space-y-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-20 bg-gray-200 dark:bg-gray-700 rounded-lg"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`bg-white dark:bg-gray-800 rounded-lg shadow ${className}`}>
      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <FiTarget className="w-5 h-5 text-gray-600 dark:text-gray-400 mr-2" />
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Your Missions</h2>
          </div>
          <div className="flex items-center space-x-3">
            <button
              onClick={handleImportMission}
              className="inline-flex items-center px-3 py-2 border border-gray-300 dark:border-gray-600 text-sm leading-4 font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors duration-200"
            >
              <FiUpload className="w-4 h-4 mr-2" />
              Import a Mission
            </button>
            <button
              onClick={handleCreateMission}
              className="inline-flex items-center px-3 py-2 border border-transparent text-sm leading-4 font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors duration-200"
            >
              <FiPlus className="w-4 h-4 mr-2" />
              Create New Mission
            </button>
          </div>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mx-6 mt-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
          <p className="text-red-800 dark:text-red-200 text-sm">{error}</p>
          <button
            onClick={() => missionActions.setError(null)}
            className="mt-2 text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-200 text-sm underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Create Mission Modal */}
      {showCreateModal && (
        <CreateMissionModal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          onSuccess={handleMissionCreated}
        />
      )}

      {/* Import Mission Modal */}
      {showImportModal && (
        <ImportMissionModal
          isOpen={showImportModal}
          onClose={() => setShowImportModal(false)}
          onSuccess={handleMissionImported}
          existingMissions={missions}
        />
      )}

      {/* Missions List */}
      <div className="p-6">
        {missions.length === 0 ? (
          <div className="text-center py-8">
            <FiTarget className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500 dark:text-gray-400 mb-4">
              No missions found. Create your first mission to get started.
            </p>
            <button
              onClick={handleCreateMission}
              className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md font-medium focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
            >
              <FiPlus className="mr-2 h-4 w-4" />
              Create First Mission
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {missions.map((mission) => (
              <div
                key={mission.id}
                className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-900/50 rounded-lg border border-gray-200 dark:border-gray-700"
              >
                <div className="flex items-center space-x-4">
                  <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900 rounded-full flex items-center justify-center">
                    <span className="text-sm font-medium text-blue-600 dark:text-blue-400">
                      {getMissionInitials(mission)}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-2 mb-1">
                      <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{mission.name}</p>
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300">
                        {mission.id}
                      </span>
                    </div>
                    <div className="flex items-center space-x-4 mt-1">
                      <div className="flex items-center text-xs text-gray-500 dark:text-gray-400">
                        <FiCalendar className="w-3 h-3 mr-1" />
                        Created: {formatDate(mission.created_at)}
                      </div>
                      {mission.updated_at !== mission.created_at && (
                        <div className="flex items-center text-xs text-gray-500 dark:text-gray-400">
                          <FiCalendar className="w-3 h-3 mr-1" />
                          Updated: {formatDate(mission.updated_at)}
                        </div>
                      )}
                    </div>
                    {mission.description && (
                      <p className="text-xs text-gray-600 dark:text-gray-400 mt-2 line-clamp-2">
                        {mission.description}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => handleEditMission(mission.id)}
                    className="p-2 rounded-lg text-gray-600 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors duration-200"
                    title="Edit mission"
                  >
                    <FiEdit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleExportMission(mission)}
                    className="p-2 rounded-lg text-green-600 hover:text-green-800 dark:text-green-400 dark:hover:text-green-200 hover:bg-green-50 dark:hover:bg-green-900/20 transition-colors duration-200"
                    title="Export mission"
                  >
                    <FiDownload className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDuplicateMission(mission)}
                    className="p-2 rounded-lg text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-200 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors duration-200"
                    title="Duplicate mission"
                  >
                    <FiCopy className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteMission(mission)}
                    className="p-2 rounded-lg text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-200 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors duration-200"
                    title="Delete mission"
                  >
                    <FiTrash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default MissionsList;
