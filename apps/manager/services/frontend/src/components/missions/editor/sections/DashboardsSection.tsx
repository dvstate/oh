import React, { useState } from "react";
import type { Mission, Dashboard } from "../../../../types";
import { FormSection, EmptyState, ActionButton } from "../../../ui";

interface DashboardsSectionProps {
  mission: Mission;
  onMissionChange: (updatedMission: Mission) => void;
}

const DashboardsSection: React.FC<DashboardsSectionProps> = ({ mission, onMissionChange }) => {
  const [selectedHealthCheckRefs, setSelectedHealthCheckRefs] = useState<
    Record<number, { serverId: string; healthCheckId: string }>
  >({});

  const addDashboard = () => {
    const newDashboard: Dashboard = {
      id: `dashboard_${Date.now()}`,
      name: "",
      description: "",
      healthCheckIds: [],
    };

    const updatedMission = {
      ...mission,
      dashboards: [...mission.dashboards, newDashboard],
    };
    onMissionChange(updatedMission);
  };

  const updateDashboard = (index: number, updatedDashboard: Dashboard) => {
    const updatedDashboards = [...mission.dashboards];
    updatedDashboards[index] = updatedDashboard;

    const updatedMission = {
      ...mission,
      dashboards: updatedDashboards,
    };
    onMissionChange(updatedMission);
  };

  const removeDashboard = (index: number) => {
    const updatedDashboards = mission.dashboards.filter((_, i) => i !== index);

    const updatedMission = {
      ...mission,
      dashboards: updatedDashboards,
    };
    onMissionChange(updatedMission);
  };

  const addHealthCheckToDashboard = (dashboardIndex: number, serverId: string, healthCheckId: string) => {
    const dashboard = mission.dashboards[dashboardIndex];

    // Check if already added
    const alreadyExists = dashboard.healthCheckIds.some(
      (ref) => ref.serverId === serverId && ref.healthCheckId === healthCheckId,
    );

    if (alreadyExists) {
      return;
    }

    const updatedDashboard = {
      ...dashboard,
      healthCheckIds: [...dashboard.healthCheckIds, { serverId, healthCheckId }],
    };

    updateDashboard(dashboardIndex, updatedDashboard);

    // Clear the selection for this dashboard
    setSelectedHealthCheckRefs((prev) => {
      const updated = { ...prev };
      delete updated[dashboardIndex];
      return updated;
    });
  };

  const removeHealthCheckFromDashboard = (dashboardIndex: number, serverId: string, healthCheckId: string) => {
    const dashboard = mission.dashboards[dashboardIndex];

    // Prevent removing if only one health check remains
    if (dashboard.healthCheckIds.length <= 1) {
      return;
    }

    const updatedDashboard = {
      ...dashboard,
      healthCheckIds: dashboard.healthCheckIds.filter(
        (ref) => !(ref.serverId === serverId && ref.healthCheckId === healthCheckId),
      ),
    };

    updateDashboard(dashboardIndex, updatedDashboard);
  };

  const getHealthCheckDetails = (serverId: string, healthCheckId: string) => {
    const server = mission.servers.find((s) => s.id === serverId);
    if (!server) return null;

    const healthCheck = server.healthChecks?.find((hc) => hc.id === healthCheckId);
    if (!healthCheck) return null;

    return {
      server,
      healthCheck,
    };
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case "BOOL":
        return "bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-300";
      case "PERCENT":
        return "bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-300";
      case "SCORE":
        return "bg-purple-100 text-purple-800 dark:bg-purple-900/20 dark:text-purple-300";
      default:
        return "bg-gray-100 text-gray-800 dark:bg-gray-900/20 dark:text-gray-300";
    }
  };

  // Build list of all available health checks across all servers
  const availableHealthChecks = mission.servers.flatMap((server) =>
    (server.healthChecks || []).map((healthCheck) => ({
      serverId: server.id,
      serverName: server.name,
      healthCheckId: healthCheck.id,
      healthCheckName: healthCheck.prettyName,
      healthCheckType: healthCheck.type,
    })),
  );

  return (
    <div className="space-y-6">
      <FormSection
        title="Dashboards"
        description="Configure dashboard layouts and widget arrangements for this mission"
      >
        <div className="flex items-center justify-end mb-6">
          <ActionButton
            onClick={addDashboard}
            variant="primary"
            icon={
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
            }
          >
            Add Dashboard
          </ActionButton>
        </div>

        {mission.dashboards.length === 0 ? (
          <EmptyState
            icon={
              <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1}
                  d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                />
              </svg>
            }
            title="No dashboards configured"
            description="Get started by creating your first dashboard."
            action={{
              label: "Add Dashboard",
              onClick: addDashboard,
            }}
          />
        ) : (
          <div className="space-y-4">
            {mission.dashboards.map((dashboard, index) => (
              <div
                key={index}
                className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6"
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white">Dashboard {index + 1}</h3>
                  <ActionButton
                    onClick={() => removeDashboard(index)}
                    variant="danger"
                    size="sm"
                    icon={
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                        />
                      </svg>
                    }
                  >
                    Remove
                  </ActionButton>
                </div>

                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Dashboard Name
                    </label>
                    <input
                      type="text"
                      value={dashboard.name}
                      onChange={(e) =>
                        updateDashboard(index, {
                          ...dashboard,
                          name: e.target.value,
                        })
                      }
                      placeholder="Enter dashboard name"
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Description
                    </label>
                    <textarea
                      rows={2}
                      value={dashboard.description || ""}
                      onChange={(e) =>
                        updateDashboard(index, {
                          ...dashboard,
                          description: e.target.value,
                        })
                      }
                      placeholder="Enter dashboard description"
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
                    />
                  </div>
                </div>

                {/* Health Checks Section */}
                <div className="mt-6 pt-6 border-t border-gray-200 dark:border-gray-600">
                  <div className="mb-4">
                    <h4 className="text-sm font-medium text-gray-900 dark:text-white mb-2">
                      Health Checks ({dashboard.healthCheckIds.length})
                    </h4>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Select health checks to display on this dashboard (minimum 1 required)
                    </p>
                  </div>

                  {/* Add Health Check Selector */}
                  <div className="flex items-end gap-2 mb-4">
                    <div className="flex-1">
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                        Select Health Check
                      </label>
                      <select
                        value={
                          selectedHealthCheckRefs[index]
                            ? `${selectedHealthCheckRefs[index].serverId}:${selectedHealthCheckRefs[index].healthCheckId}`
                            : ""
                        }
                        onChange={(e) => {
                          if (e.target.value) {
                            const [serverId, healthCheckId] = e.target.value.split(":");
                            setSelectedHealthCheckRefs((prev) => ({
                              ...prev,
                              [index]: { serverId, healthCheckId },
                            }));
                          }
                        }}
                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
                        disabled={availableHealthChecks.length === 0}
                      >
                        <option value="">
                          {availableHealthChecks.length === 0
                            ? "No health checks available"
                            : "Choose a health check..."}
                        </option>
                        {availableHealthChecks.map((hc) => (
                          <option
                            key={`${hc.serverId}:${hc.healthCheckId}`}
                            value={`${hc.serverId}:${hc.healthCheckId}`}
                          >
                            {hc.serverName} - {hc.healthCheckName} ({hc.healthCheckType})
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      onClick={() => {
                        const selected = selectedHealthCheckRefs[index];
                        if (selected) {
                          addHealthCheckToDashboard(index, selected.serverId, selected.healthCheckId);
                        }
                      }}
                      disabled={!selectedHealthCheckRefs[index]}
                      className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Add
                    </button>
                  </div>

                  {/* Display Added Health Checks */}
                  {dashboard.healthCheckIds.length > 0 ? (
                    <div className="space-y-2">
                      {dashboard.healthCheckIds.map((ref, refIndex) => {
                        const details = getHealthCheckDetails(ref.serverId, ref.healthCheckId);
                        if (!details) {
                          return (
                            <div
                              key={refIndex}
                              className="flex items-center justify-between p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-md"
                            >
                              <div className="flex items-center space-x-3">
                                <svg
                                  className="w-5 h-5 text-red-600 dark:text-red-400"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                                  />
                                </svg>
                                <div>
                                  <p className="text-sm font-medium text-red-800 dark:text-red-200">
                                    Invalid Reference
                                  </p>
                                  <p className="text-xs text-red-600 dark:text-red-300">
                                    Server: {ref.serverId}, Health Check: {ref.healthCheckId}
                                  </p>
                                </div>
                              </div>
                              <button
                                onClick={() => removeHealthCheckFromDashboard(index, ref.serverId, ref.healthCheckId)}
                                className="p-1 text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 transition-colors"
                                title="Remove"
                              >
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M6 18L18 6M6 6l12 12"
                                  />
                                </svg>
                              </button>
                            </div>
                          );
                        }

                        const { server, healthCheck } = details;
                        const canRemove = dashboard.healthCheckIds.length > 1;

                        return (
                          <div
                            key={refIndex}
                            className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-md"
                          >
                            <div className="flex items-center space-x-3 flex-1 min-w-0">
                              <svg
                                className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                                />
                              </svg>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center space-x-2 mb-1">
                                  <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                                    {healthCheck.prettyName}
                                  </p>
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium flex-shrink-0 ${getTypeColor(
                                      healthCheck.type,
                                    )}`}
                                  >
                                    {healthCheck.type}
                                  </span>
                                </div>
                                <p className="text-xs text-gray-600 dark:text-gray-400">
                                  Server: <span className="font-medium">{server.name}</span> | Check ID:{" "}
                                  {healthCheck.id}
                                </p>
                              </div>
                            </div>
                            <button
                              onClick={() => removeHealthCheckFromDashboard(index, ref.serverId, ref.healthCheckId)}
                              disabled={!canRemove}
                              className="p-1 text-gray-400 hover:text-red-600 dark:hover:text-red-400 transition-colors disabled:opacity-30 disabled:cursor-not-allowed flex-shrink-0 ml-2"
                              title={
                                canRemove
                                  ? "Remove health check"
                                  : "Cannot remove - dashboard requires at least 1 health check"
                              }
                            >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                />
                              </svg>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-center py-8 bg-gray-50 dark:bg-gray-700/50 rounded-md border-2 border-dashed border-gray-300 dark:border-gray-600">
                      <svg
                        className="mx-auto h-8 w-8 text-gray-400 dark:text-gray-500 mb-2"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M12 4v16m8-8H4" />
                      </svg>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        No health checks added yet. Select one above to get started.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </FormSection>
    </div>
  );
};

export default DashboardsSection;
