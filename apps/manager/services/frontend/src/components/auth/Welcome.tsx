import React, { useState, useEffect } from "react";
import { useStore } from "@nanostores/react";
import { currentUser } from "../../stores/auth";
import { getUserShortDisplayName } from "../../util/user-display";
import { CreateMissionModal } from "../missions/CreateMissionModal";

export const Welcome: React.FC = () => {
  const user = useStore(currentUser);
  const [missions, setMissions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  if (!user) {
    return null;
  }

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "Never";
    return new Date(dateString).toLocaleString();
  };

  // TODO: Replace with actual mission service call
  useEffect(() => {
    // Simulate loading missions
    const loadMissions = async () => {
      setLoading(true);
      // Simulate API call delay
      await new Promise((resolve) => setTimeout(resolve, 500));
      // For now, simulate no missions
      setMissions([]);
      setLoading(false);
    };

    loadMissions();
  }, []);

  const handleCreateMission = () => {
    setIsModalOpen(true);
  };

  const handleSelectMission = () => {
    // Navigate to mission selection page
    window.location.href = "/missions";
  };

  const handleModalClose = () => {
    setIsModalOpen(false);
  };

  const handleMissionCreated = (missionId: string) => {
    // Navigate to the mission editor using query parameter
    window.location.href = `/missions?id=${missionId}`;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Welcome Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Welcome, {getUserShortDisplayName(user)}!</h1>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          Manage and monitor your infrastructure with Odyssey Health.
        </p>
        <div className="mt-2 text-sm text-gray-500 dark:text-gray-500">Last login: {formatDate(user.last_login)}</div>
      </div>

      {/* Mission Guidance */}
      <div className="max-w-2xl mx-auto">
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-8">
          {loading ? (
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
              <p className="mt-4 text-gray-600 dark:text-gray-400">Loading missions...</p>
            </div>
          ) : missions.length === 0 ? (
            <div className="text-center">
              <div className="w-16 h-16 bg-blue-100 dark:bg-blue-900 rounded-full flex items-center justify-center mx-auto mb-6">
                <svg
                  className="w-8 h-8 text-blue-600 dark:text-blue-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
                  />
                </svg>
              </div>
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">Create Your First Mission</h2>
              <div className="text-gray-600 dark:text-gray-400 mb-6 leading-relaxed">
                <ul>
                  <li>Missions help organize your servers and settings.</li>
                  <li>You can define as many missions as you need.</li>
                </ul>
              </div>
              <button
                onClick={handleCreateMission}
                className="inline-flex items-center px-6 py-3 border border-transparent text-base font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors duration-200"
              >
                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
                Create First Mission
              </button>
            </div>
          ) : (
            <div className="text-center">
              <div className="w-16 h-16 bg-green-100 dark:bg-green-900 rounded-full flex items-center justify-center mx-auto mb-6">
                <svg
                  className="w-8 h-8 text-green-600 dark:text-green-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                  />
                </svg>
              </div>
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">Ready to Monitor</h2>
              <p className="text-gray-600 dark:text-gray-400 mb-6 leading-relaxed">
                You have {missions.length} mission
                {missions.length !== 1 ? "s" : ""} configured. To get started, select an existing mission or create a
                new one to begin monitoring your infrastructure.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <button
                  onClick={handleSelectMission}
                  className="inline-flex items-center px-6 py-3 border border-gray-300 dark:border-gray-600 text-base font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 hover:bg-gray-50 dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors duration-200"
                >
                  <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                    />
                  </svg>
                  Select Mission
                </button>
                <button
                  onClick={handleCreateMission}
                  className="inline-flex items-center px-6 py-3 border border-transparent text-base font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors duration-200"
                >
                  <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                  </svg>
                  Create New Mission
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Create Mission Modal */}
      <CreateMissionModal isOpen={isModalOpen} onClose={handleModalClose} onSuccess={handleMissionCreated} />
    </div>
  );
};
